import express from "express";

// Create router instance
const router = express.Router();

// GET /api/health
router.get("/", (req, res) => {

    res.status(200).json({
        success: true,
        status: "OK",
        message: "Login System API is running"
    });

});

export default router;