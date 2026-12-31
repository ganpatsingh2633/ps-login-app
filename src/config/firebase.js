import "dotenv/config";

import { initializeApp, getApps } from "firebase-admin/app";
import { cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import path from "node:path";
import { readFileSync } from "node:fs";

// Read the service account key path from .env
const keyPath = process.env.firebase_key_path;

// Validate environment variable
if (!keyPath) {
    throw new Error("firebase_key_path is missing in .env");
}

// Convert relative path to absolute path
const absolutePath = path.resolve(keyPath);

// Read and parse the service account JSON file
const serviceAccount = JSON.parse(
    readFileSync(absolutePath, "utf8")
);

// Initialize Firebase only once
const firebaseApp = getApps()[0] ?? initializeApp({
    credential: cert(serviceAccount)
});

// Get Firestore database instance
const db = getFirestore(firebaseApp);

// Export database for other files
export { db };