import {
    describe,
    it,
    expect
} from "vitest";

import express from "express";
import request from "supertest";

import {
    googleLoginLimiter,
    googleCallbackLimiter,
    sessionLimiter,
    logoutLimiter,
    apiLimiter
} from "../../middleware/rateLimit.middleware.ts";

const app = express();

app.get("/google", googleLoginLimiter, (_req, res) => {
    res.status(200).json({ success: true });
});

app.get("/callback", googleCallbackLimiter, (_req, res) => {
    res.status(200).json({ success: true });
});

app.get("/session", sessionLimiter, (_req, res) => {
    res.status(200).json({ success: true });
});

app.post("/logout", logoutLimiter, (_req, res) => {
    res.status(200).json({ success: true });
});

app.get("/api", apiLimiter, (_req, res) => {
    res.status(200).json({ success: true });
});

describe("Rate Limiting Middleware", () => {

    it("enforces Google login rate limits", async () => {

        for (let i = 0; i < 20; i++) {
            await request(app)
                .get("/google")
                .expect(200);
        }

        const response = await request(app)
            .get("/google")
            .expect(429);

        expect(response.body).toEqual({
            success: false,
            message:
                "Too many sign-in attempts. Please try again later."
        });

        expect(response.headers["retry-after"])
            .toBeDefined();

        expect(response.headers["ratelimit"])
            .toBeDefined();

        expect(response.headers["x-ratelimit-limit"])
            .toBeUndefined();
    });

    it("enforces Google callback rate limits", async () => {

        for (let i = 0; i < 30; i++) {
            await request(app)
                .get("/callback")
                .expect(200);
        }

        const response = await request(app)
            .get("/callback")
            .expect(429);

        expect(response.body).toEqual({
            success: false,
            message:
                "Too many authentication requests. Please try again later."
        });
    });

    it("enforces session validation rate limits", async () => {

        for (let i = 0; i < 120; i++) {
            await request(app)
                .get("/session")
                .expect(200);
        }

        const response = await request(app)
            .get("/session")
            .expect(429);

        expect(response.body).toEqual({
            success: false,
            message:
                "Too many session requests. Please try again later."
        });
    });

    it("enforces logout rate limits", async () => {

        for (let i = 0; i < 20; i++) {
            await request(app)
                .post("/logout")
                .expect(200);
        }

        const response = await request(app)
            .post("/logout")
            .expect(429);

        expect(response.body).toEqual({
            success: false,
            message:
                "Too many logout requests. Please try again later."
        });
    });

    it("enforces general API rate limits", async () => {

        for (let i = 0; i < 300; i++) {
            await request(app)
                .get("/api")
                .expect(200);
        }

        const response = await request(app)
            .get("/api")
            .expect(429);

        expect(response.body).toEqual({
            success: false,
            message:
                "Too many requests. Please try again later."
        });
    });
});