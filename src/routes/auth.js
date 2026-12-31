import express from "express";
import bcrypt from "bcrypt";
import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { db } from "../config/firebase.js";
import jwt from "jsonwebtoken";
import requireAuth from "../middleware/requireAuth.js";
import { rateLimit } from "express-rate-limit";

const router = express.Router();

const verifyOrigin = (req, res, next) => {
    const origin = req.get("Origin");

    if (origin !== process.env.APP_ORIGIN) {
        return res.status(403).json({
            success: false,
            message: "Request origin not allowed"
        });
    }

    next();
};
// ==========================================
// RATE LIMITING MIDDLEWARE
// ==========================================

// Protect signup API from fake account creation
const signupLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: 5,                // 5 requests per IP

    standardHeaders: "draft-8",
    legacyHeaders: false,
    statusCode: 429,

    message: {
        success: false,
        message: "Too many signup attempts. Please try again later."
    }
});


// Protect login API from brute-force attacks
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 5,                // 5 requests per IP

    standardHeaders: "draft-8",
    legacyHeaders: false,
    statusCode: 429,

    message: {
        success: false,
        message: "Too many login attempts. Please try again later."
    }
});

const accountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,

    // Only apply this limiter to valid email input types
    skip: (req) =>
        typeof req.body?.email !== "string" ||
        !req.body.email.trim(),

    // Identify the account using normalized email
    keyGenerator: (req) =>
        createHash("sha256")
            .update(req.body.email.trim().toLowerCase())
            .digest("hex"),

    skipSuccessfulRequests: true,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        success: false,
        message: "Too many login attempts. Please try again later."
    }
});

// Protect profile API from excessive requests
const profileLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 100,              // 100 requests per IP

    standardHeaders: "draft-8",
    legacyHeaders: false,
    statusCode: 429,

    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});


// Prevent excessive logout requests
const logoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 20,               // 20 requests per IP

    standardHeaders: "draft-8",
    legacyHeaders: false,
    statusCode: 429,

    message: {
        success: false,
        message: "Too many logout requests. Please try again later."
    }
});


// ==========================================
// STEP 3: SIGNUP API
// POST /api/signup
// ==========================================

router.post("/signup", signupLimiter, verifyOrigin, async (req, res) => {
    try {
        const { name, email, password } = req.body ?? {};

        // Check required fields and data types
        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !name.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "Name, email and password are required"
            });
        }

        // Normalize email
        const normalizedEmail = email.trim().toLowerCase();

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: "Invalid email address"
            });
        }

        // Validate password length
        // bcrypt supports a maximum of 72 bytes
        if (
            password.length < 8 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters and at most 72 bytes"
            });
        }

        // Check whether the email already exists
        const existingUser = await db
            .collection("users")
            .where("email", "==", normalizedEmail)
            .limit(1)
            .get();

        if (!existingUser.empty) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        // Hash password with bcrypt cost 10
        const passwordHash = await bcrypt.hash(password, 10);

        // Generate deterministic user ID
        // Prevent duplicate signups during concurrent requests
        const userId = createHash("sha256")
            .update(normalizedEmail)
            .digest("hex");

        const userRef = db.collection("users").doc(userId);

        // Create user document in Firestore
        // create() fails if the document already exists
        await userRef.create({
            name: name.trim(),
            email: normalizedEmail,
            passwordHash,
            createdAt: FieldValue.serverTimestamp()
        });

        // Return success without exposing password hash
        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            userId: userRef.id
        });

    } catch (error) {

        // Firestore ALREADY_EXISTS error
        if (error.code === 6) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        // Log errors without exposing sensitive information
        console.error("Signup failed:", error.code ?? error.name);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});


// ==========================================
// STEP 4: LOGIN API
// POST /api/login
// ==========================================

router.post("/login", loginLimiter,verifyOrigin, accountLimiter, async (req, res) => {
    try {
        const { email, password } = req.body ?? {};

        // Validate required fields
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }
        // Prevent bcrypt password truncation
        if (Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Invalid password length"
            });
        }
        // Normalize email
        const normalizedEmail = email.trim().toLowerCase();

        // Find user in Firestore
        const snapshot = await db
            .collection("users")
            .where("email", "==", normalizedEmail)
            .limit(1)
            .get();

        // User does not exist
        if (snapshot.empty) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }
        // Create once during application startup
        const DUMMY_HASH = await bcrypt.hash(
            "dummy-password-not-used-for-login",
            10
        );
        // Get user document
        const userDoc = snapshot.docs[0];
        const user = userDoc?.data();

        // Perform bcrypt comparison even if user does not exist
        const isMatch = await bcrypt.compare(
            password,
            user?.passwordHash ?? DUMMY_HASH
        );

        if (!userDoc || !isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        // Generate JWT with 15-minute expiration
        const token = jwt.sign(
            { sub: userDoc.id },
            process.env.JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: "15m"
            }
        );

        // Store JWT inside HttpOnly cookie
        res.cookie("token", token, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 15 * 60 * 1000,
            path: "/"
        });

        // Prevent caching of login response
        res.set("Cache-Control", "no-store");

        return res.status(200).json({
            success: true,
            message: "Login successful"
        });

    } catch (error) {

        // Log errors without exposing credentials
        console.error("Login failed:", error.code ?? error.name);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});


// ==========================================
// STEP 5: PROTECTED PROFILE API
// GET /api/me
// ==========================================

router.get("/me", profileLimiter, requireAuth, async (req, res) => {
    try {

        // Get authenticated user ID from middleware
        const userId = req.userid;

        // Find user document in Firestore
        const userDoc = await db
            .collection("users")
            .doc(userId)
            .get();

        // Check whether the user still exists
        if (!userDoc.exists) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        // Retrieve user data
        const user = userDoc.data();

        // Prevent caching of private user information
        res.set("Cache-Control", "no-store");

        // Return only safe user information
        // NEVER return passwordHash
        return res.status(200).json({
            success: true,
            user: {
                id: userDoc.id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {

        console.error(
            "Profile fetch failed:",
            error.code ?? error.name
        );

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});


// ==========================================
// STEP 5: LOGOUT API
// POST /api/logout
// ==========================================

router.post("/logout", logoutLimiter,verifyOrigin, (req, res) => {

    // Clear the authentication cookie
    res.clearCookie("token", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/"
    });

    // Prevent caching of logout response
    res.set("Cache-Control", "no-store");

    // Return logout success response
    return res.status(200).json({
        success: true,
        message: "Logout successful"
    });
});


// ==========================================
// EXPORT ROUTER
// ==========================================

export default router;