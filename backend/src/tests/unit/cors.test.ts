import {
    describe,
    it,
    expect
} from "vitest";

import express from "express";
import request from "supertest";

import {
    createCorsMiddleware
} from "../../middleware/cors.middleware.ts";

const trustedOrigin = "http://localhost:5173";
const productionOrigin = "https://gymtracker.example.com";

const app = express();

app.use(
    createCorsMiddleware([
        trustedOrigin,
        productionOrigin
    ])
);

app.get("/test", (_req, res) => {
    res.status(200).json({ success: true });
});

app.post("/test", (_req, res) => {
    res.status(200).json({ success: true });
});

describe("Secure CORS Middleware", () => {

    it("allows trusted development origins", async () => {

        const response = await request(app)
            .get("/test")
            .set("Origin", trustedOrigin)
            .expect(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBe(trustedOrigin);
    });

    it("allows trusted production origins", async () => {

        const response = await request(app)
            .get("/test")
            .set("Origin", productionOrigin)
            .expect(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBe(productionOrigin);
    });

    it("supports credentialed requests", async () => {

        const response = await request(app)
            .get("/test")
            .set("Origin", trustedOrigin)
            .expect(200);

        expect(
            response.headers["access-control-allow-credentials"]
        ).toBe("true");
    });

    it.each([
        "https://malicious.example.com",
        "http://localhost:5174",
        "https://localhost:5173",
        "http://localhost:5173.evil.example.com",
        "null"
    ])("does not authorize untrusted origin: %s", async (origin) => {

        const response = await request(app)
            .get("/test")
            .set("Origin", origin)
            .expect(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBeUndefined();

        expect(
            response.headers["access-control-allow-credentials"]
        ).toBeUndefined();
    });

    it("supports requests without an Origin header", async () => {

        const response = await request(app)
            .get("/test")
            .expect(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBeUndefined();
    });

    it("never returns a wildcard origin", async () => {

        const response = await request(app)
            .get("/test")
            .set("Origin", trustedOrigin)
            .expect(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).not.toBe("*");
    });

    it("includes Origin in the Vary header", async () => {

        const response = await request(app)
            .get("/test")
            .set("Origin", trustedOrigin)
            .expect(200);

        expect(response.headers.vary).toContain("Origin");
    });

    it("handles trusted preflight requests", async () => {

        const response = await request(app)
            .options("/test")
            .set("Origin", trustedOrigin)
            .set("Access-Control-Request-Method", "POST")
            .set("Access-Control-Request-Headers", "Content-Type")
            .expect(204);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBe(trustedOrigin);

        expect(
            response.headers["access-control-allow-credentials"]
        ).toBe("true");
    });

    it("allows configured HTTP methods", async () => {

        const response = await request(app)
            .options("/test")
            .set("Origin", trustedOrigin)
            .set("Access-Control-Request-Method", "PATCH")
            .expect(204);

        const methods =
            response.headers["access-control-allow-methods"]
                .split(",");

        expect(methods).toEqual([
            "GET",
            "HEAD",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS"
        ]);
    });

    it("allows JSON requests with an idempotency key", async () => {

        const response = await request(app)
            .options("/test")
            .set("Origin", trustedOrigin)
            .set("Access-Control-Request-Method", "POST")
            .set("Access-Control-Request-Headers", "Content-Type, X-Workout-Owner, Idempotency-Key")
            .expect(204);

        expect(
            response.headers["access-control-allow-headers"]
        ).toBe("Content-Type,X-Workout-Owner,Idempotency-Key");
    });

    it("does not authorize arbitrary request headers", async () => {

        const response = await request(app)
            .options("/test")
            .set("Origin", trustedOrigin)
            .set("Access-Control-Request-Method", "POST")
            .set("Access-Control-Request-Headers", "X-Custom-Header")
            .expect(204);

        expect(
            response.headers["access-control-allow-headers"]
        ).not.toContain("X-Custom-Header");
    });

    it("sets the preflight cache duration", async () => {

        const response = await request(app)
            .options("/test")
            .set("Origin", trustedOrigin)
            .set("Access-Control-Request-Method", "POST")
            .expect(204);

        expect(
            response.headers["access-control-max-age"]
        ).toBe("600");
    });

    it("does not authorize untrusted preflight requests", async () => {

        const response = await request(app)
            .options("/test")
            .set("Origin", "https://malicious.example.com")
            .set("Access-Control-Request-Method", "POST");

        expect(
            response.headers["access-control-allow-origin"]
        ).toBeUndefined();

        expect(
            response.headers["access-control-allow-credentials"]
        ).toBeUndefined();
    });

    it("does not authorize origins with an empty allowlist", async () => {

        const isolatedApp = express();

        isolatedApp.use(createCorsMiddleware([]));

        isolatedApp.get("/test", (_req, res) => {
            res.sendStatus(200);
        });

        const response = await request(isolatedApp)
            .get("/test")
            .set("Origin", trustedOrigin)
            .expect(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBeUndefined();
    });
});
