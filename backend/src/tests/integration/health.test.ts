import { describe, it, expect, vi } from "vitest";

import request from "supertest";

// Configure authentication for testing
vi.stubEnv("GYM_AUTH_DISABLED", "true");

// Import app after setting environment variables
const { default: app } = await import("../../app.ts");


describe("Health API", () => {

    it("should return HTTP 200", async () => {

        const response = await request(app)
            .get("/");

        expect(response.status).toBe(200);
    });


    it("should return a successful response", async () => {

        const response = await request(app)
            .get("/");

        expect(response.body.success).toBe(true);
    });


    it("should return the correct health message", async () => {

        const response = await request(app)
            .get("/");

        expect(response.body.message).toBe(
            "GymTracker API is running"
        );
    });


    it("should return a JSON response", async () => {

        const response = await request(app)
            .get("/");

        expect(response.headers["content-type"])
            .toContain("application/json");
    });


    it("should return HTTP 404 for unknown routes", async () => {

        const response = await request(app)
            .get("/unknown-route");

        expect(response.status).toBe(404);

        expect(response.body.success).toBe(false);
    });

});