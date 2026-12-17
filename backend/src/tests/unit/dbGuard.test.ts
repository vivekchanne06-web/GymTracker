import { describe, it, expect, vi, afterEach } from "vitest";
import mongoose from "mongoose";
import connectDB from "../../config/db.ts";

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("V2 Database Protection", () => {
    it.each([
        ["missing URI", "", "MONGO_URI is missing"],
        ["invalid URI", "invalid-uri", "Invalid MongoDB connection URI"],
        ["invalid protocol", "https://localhost/gymtracker_v2_dev", "Invalid MongoDB protocol"],
        ["V1 database", "mongodb://localhost:27017/GymTracker", "Database connection blocked"],
        ["unknown database", "mongodb://localhost:27017/unknown", "Database connection blocked"],
        ["missing database name", "mongodb://localhost:27017", "Database connection blocked"]
    ])("should reject %s", async (_, uri, message) => {
        vi.stubEnv("MONGO_URI", uri);

        const connectSpy = vi.spyOn(mongoose, "connect");

        await expect(connectDB()).rejects.toThrow(message);

        expect(connectSpy).not.toHaveBeenCalled();
    });
});