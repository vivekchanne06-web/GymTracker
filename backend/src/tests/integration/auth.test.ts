import {
    describe,
    it,
    expect,
    afterEach,
    vi
} from "vitest";

import express from "express";
import request from "supertest";

import BodyMeasurement from "../../models/bodyMeasurement.model.ts";

import {
    createAuthMiddleware
} from "../../middleware/auth.middleware.ts";

import "../setup.ts";


// Fake token exclusively for automated testing
const TEST_TOKEN = "a".repeat(64);


// Configure authentication before importing app
vi.stubEnv("NODE_ENV", "test");

vi.stubEnv("GYM_AUTH_DISABLED", "false");

vi.stubEnv("GYM_ACCESS_TOKEN", TEST_TOKEN);

const { default: app } = await import("../../app.ts");

// The middleware has already captured its configuration
vi.unstubAllEnvs();


// Restore temporary environment changes
afterEach(() => {
    vi.unstubAllEnvs();
});


// ==========================================
// AUTHENTICATION API TESTS
// ==========================================

describe("Authentication API", () => {

    it("should allow access to the public health endpoint", async () => {

        const response = await request(app)
            .get("/");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

    });


    it("should reject read requests without an access token", async () => {

        const response = await request(app)
            .get("/api/exercises");

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);

    });


    it("should reject unauthorized write requests", async () => {

        const response = await request(app)
            .post("/api/body-measurements")
            .send({
                weight: 75
            });

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);

        // Unauthorized data must not be saved
        expect(await BodyMeasurement.countDocuments())
            .toBe(0);

    });


    it("should reject an invalid access token", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .set(
                "Authorization",
                "Bearer invalid-token"
            );

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);

    });


    it("should reject incorrect authorization format", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .set(
                "Authorization",
                `Basic ${TEST_TOKEN}`
            );

        expect(response.status).toBe(401);

    });


    it("should accept a valid access token", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .set(
                "Authorization",
                `Bearer ${TEST_TOKEN}`
            );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(response.body.data).toEqual([]);

    });

});


// ==========================================
// AUTHENTICATION CONFIGURATION TESTS
// ==========================================

describe("Authentication Configuration", () => {

    it("should reject disabled authentication in production", () => {

        vi.stubEnv("NODE_ENV", "production");

        vi.stubEnv("GYM_AUTH_DISABLED", "true");

        expect(() => createAuthMiddleware())
            .toThrow(
                "Authentication cannot be disabled in production"
            );

    });


    it.each([
        {
            name: "missing token",
            token: undefined
        },
        {
            name: "short token",
            token: "12345"
        }
    ])("should reject configuration with $name", ({ token }) => {

        vi.stubEnv("NODE_ENV", "production");

        vi.stubEnv("GYM_AUTH_DISABLED", "false");

        vi.stubEnv("GYM_ACCESS_TOKEN", token);

        expect(() => createAuthMiddleware())
            .toThrow(
                "GYM_ACCESS_TOKEN must contain at least 32 characters"
            );

    });


    it("should allow disabled authentication in development", async () => {

        vi.stubEnv("NODE_ENV", "development");

        vi.stubEnv("GYM_AUTH_DISABLED", "true");

        // Small Express application to test middleware
        const testApp = express();

        testApp.use("/api", createAuthMiddleware());

        testApp.get("/api/test", (req, res) => {
            res.status(200).json({
                success: true
            });
        });

        const response = await request(testApp)
            .get("/api/test");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

    });

});