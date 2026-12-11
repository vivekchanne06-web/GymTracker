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


// ==================== TEST CONFIGURATION ====================

const TEST_PIN = "4827";
const TEST_SECRET = "a".repeat(64);
const TEST_ORIGIN = "http://localhost:5173";

vi.stubEnv("NODE_ENV", "test");
vi.stubEnv("SERVE_FRONTEND", "false");
vi.stubEnv("GYM_AUTH_DISABLED", "false");
vi.stubEnv("GYM_ACCESS_TOKEN", TEST_PIN);
vi.stubEnv("GYM_SESSION_SECRET", TEST_SECRET);

const { default: app } = await import("../../app.ts");

vi.unstubAllEnvs();

afterEach(() => {
    vi.unstubAllEnvs();
});


// ==================== AUTHENTICATION API ====================

describe("Authentication API", () => {

    it("should allow access to the health endpoint", async () => {

        const response = await request(app)
            .get("/health");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

    });


    it("should reject unauthenticated read requests", async () => {

        const response = await request(app)
            .get("/api/exercises");

        expect(response.status).toBe(401);

    });


    it("should reject unauthorized write requests", async () => {

        const response = await request(app)
            .post("/api/body-measurements")
            .send({ weight: 75 });

        expect(response.status).toBe(401);

        expect(await BodyMeasurement.countDocuments())
            .toBe(0);

    });


    it("should reject an incorrect PIN", async () => {

        const response = await request(app)
            .post("/api/auth/login")
            .set("Origin", TEST_ORIGIN)
            .send({ pin: "0000" });

        expect(response.status).toBe(401);

    });


    it("should reject an invalid origin", async () => {

        const response = await request(app)
            .post("/api/auth/login")
            .set("Origin", "https://untrusted.example")
            .send({ pin: TEST_PIN });

        expect(response.status).toBe(403);

    });


    it("should accept a correct PIN and create a session", async () => {

        const agent = request.agent(app);

        const response = await agent
            .post("/api/auth/login")
            .set("Origin", TEST_ORIGIN)
            .send({ pin: TEST_PIN });

        expect(response.status).toBe(200);

        const cookie = response.headers["set-cookie"][0];

        expect(cookie).toContain("gym_session=");
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("SameSite=Strict");
        expect(cookie).toContain("Max-Age=2592000");

        const session = await agent
            .get("/api/auth/session");

        expect(session.status).toBe(200);

    });


    it("should allow authenticated API requests", async () => {

        const agent = request.agent(app);

        await agent
            .post("/api/auth/login")
            .set("Origin", TEST_ORIGIN)
            .send({ pin: TEST_PIN })
            .expect(200);

        const response = await agent
            .get("/api/exercises");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

    });


    it("should reject an invalid session cookie", async () => {

        const response = await request(app)
            .get("/api/auth/session")
            .set("Cookie", "gym_session=invalid-session");

        expect(response.status).toBe(401);

    });


    it("should reject bearer PIN authentication", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .set("Authorization", `Bearer ${TEST_PIN}`);

        expect(response.status).toBe(401);

    });


    it("should clear the session after logout", async () => {

        const agent = request.agent(app);

        await agent
            .post("/api/auth/login")
            .set("Origin", TEST_ORIGIN)
            .send({ pin: TEST_PIN })
            .expect(200);

        await agent
            .post("/api/auth/logout")
            .set("Origin", TEST_ORIGIN)
            .expect(200);

        await agent
            .get("/api/auth/session")
            .expect(401);

    });

    it("should reject expired sessions", async () => {

    const response = await request(app)
        .post("/api/auth/login")
        .set("Origin", TEST_ORIGIN)
        .send({ pin: TEST_PIN })
        .expect(200);

    const cookie = response.headers["set-cookie"][0]
        .split(";")[0];

    const futureTime =
        Date.now() + (31 * 24 * 60 * 60 * 1000);

    const clock = vi.spyOn(Date, "now")
        .mockReturnValue(futureTime);

    try {

        await request(app)
            .get("/api/auth/session")
            .set("Cookie", cookie)
            .expect(401);

    } finally {

        clock.mockRestore();

    }

});

});


// ==================== LOGIN PROTECTION ====================

describe("Login protection", () => {

    it("should block repeated incorrect PIN attempts", async () => {

        vi.stubEnv("NODE_ENV", "test");
        vi.stubEnv("GYM_AUTH_DISABLED", "false");
        vi.stubEnv("GYM_ACCESS_TOKEN", TEST_PIN);
        vi.stubEnv("GYM_SESSION_SECRET", TEST_SECRET);

        const testApp = express();

        testApp.use(express.json());
        testApp.use("/api", createAuthMiddleware());

        for (let i = 0; i < 20; i++) {

            await request(testApp)
                .post("/api/auth/login")
                .set("Origin", TEST_ORIGIN)
                .send({ pin: "0000" })
                .expect(401);

        }

        // Even the correct PIN must be blocked during lockout

        const response = await request(testApp)
            .post("/api/auth/login")
            .set("Origin", TEST_ORIGIN)
            .send({ pin: TEST_PIN });

        expect(response.status).toBe(429);
        expect(response.headers["retry-after"]).toBeDefined();

    });

});


// ==================== CONFIGURATION TESTS ====================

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
        undefined,
        "123",
        "12345",
        "abcd"
    ])("should reject invalid PIN configuration: %s", pin => {

        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("GYM_AUTH_DISABLED", "false");
        vi.stubEnv("GYM_ACCESS_TOKEN", pin);
        vi.stubEnv("GYM_SESSION_SECRET", TEST_SECRET);

        expect(() => createAuthMiddleware())
            .toThrow(
                "GYM_ACCESS_TOKEN must be a 4-digit PIN"
            );

    });


    it("should reject an invalid session secret", () => {

        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("GYM_AUTH_DISABLED", "false");
        vi.stubEnv("GYM_ACCESS_TOKEN", TEST_PIN);
        vi.stubEnv("GYM_SESSION_SECRET", "invalid");

        expect(() => createAuthMiddleware())
            .toThrow(
                "GYM_SESSION_SECRET must contain 64 hexadecimal characters"
            );

    });


    it("should create secure cookies in production", async () => {

        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("GYM_AUTH_DISABLED", "false");
        vi.stubEnv("GYM_ACCESS_TOKEN", TEST_PIN);
        vi.stubEnv("GYM_SESSION_SECRET", TEST_SECRET);

        const testApp = express();

        testApp.use(express.json());
        testApp.use("/api", createAuthMiddleware());

        const response = await request(testApp)
            .post("/api/auth/login")
            .set("Host", "gymtracker.example")
            .set("Origin", "https://gymtracker.example")
            .send({ pin: TEST_PIN });

        expect(response.status).toBe(200);

        const cookie = response.headers["set-cookie"][0];

        expect(cookie).toContain("Secure");
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("SameSite=Strict");

    });


    it("should allow disabled authentication in development", async () => {

        vi.stubEnv("NODE_ENV", "development");
        vi.stubEnv("GYM_AUTH_DISABLED", "true");

        const testApp = express();

        testApp.use("/api", createAuthMiddleware());

        testApp.get("/api/test", (_req, res) => {

            res.json({ success: true });

        });

        await request(testApp)
            .get("/api/test")
            .expect(200);

    });

});