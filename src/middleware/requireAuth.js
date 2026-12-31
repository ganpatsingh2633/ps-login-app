import jwt from "jsonwebtoken";

// Middleware to protect authenticated routes
const requireAuth = (req, res, next) => {

    // Read JWT from the token cookie
    const token = req.cookies?.token;

    // Check whether the token exists
    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Please log in"
        });
    }

    // Check server configuration
    if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET is not configured");

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }

    try {
        // Verify JWT signature and expiration
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ["HS256"]
            }
        );

        // Validate the user ID inside the token
        if (
            typeof decoded.sub !== "string" ||
            !decoded.sub
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired token"
            });
        }

        // Attach authenticated user ID to the request
        req.userid = decoded.sub;

    } catch (error) {

        // Invalid, modified or expired JWT
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }

    // Continue to the protected route
    next();
};

export default requireAuth;