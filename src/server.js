import "dotenv/config";
import app from "./app.js";
import { db } from "./config/firebase.js";

const PORT = Number(process.env.PORT) || 3000;

// Validate JWT secret configuration
if (!/^[a-fA-F0-9]{64}$/.test(process.env.JWT_SECRET ?? "")) {
    throw new Error("A valid JWT_SECRET is required");
}
// Test Firestore connection
try {
    await db.collection("connection_test").limit(1).get();

    console.log("Firestore connected successfully!");
} catch (error) {
    console.error("Firestore connection failed:", error.code);
    process.exit(1);
}

// Start Express server
const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

// Handle server startup errors
server.on("error", (error) => {
    console.error("Server error:", error.message);
    process.exit(1);
});