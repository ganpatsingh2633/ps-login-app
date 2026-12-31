import express from "express";
import path from "node:path";
import cookieParser from "cookie-parser";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.js";

// Create Express application
const app = express();

// Parse incoming JSON requests
app.use(express.json({ limit: "10kb" }));

// Parse URL-encoded form data
app.use(express.urlencoded({ extended: false }));

// Parse incoming cookies
app.use(cookieParser());

// Serve static files
app.use(express.static(path.resolve("public")));

// Register API routes
app.use("/api/health", healthRoutes);
app.use("/api", authRoutes);

// Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});
// Global error-handling middleware
app.use((err, req, res, next) => {

    if (res.headersSent) {
        return next(err);
    }

    console.error("Application error:", err.name);

    // Invalid JSON request
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON request"
        });
    }

    // Request body too large
    if (err.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request body too large"
        });
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});
export default app;