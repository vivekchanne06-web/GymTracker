import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";

const origin = "http://localhost:5173";
const html = "<!doctype html><html><body>GymTracker test shell</body></html>";

let fixtureRoot: string;
let app: typeof import("../../app.ts").default;

beforeAll(async () => {
    fixtureRoot = mkdtempSync(path.join(tmpdir(), "gymtracker-frontend-"));
    const backendPath = path.join(fixtureRoot, "backend");
    const frontendPath = path.join(fixtureRoot, "frontend", "dist");

    mkdirSync(backendPath, { recursive: true });
    mkdirSync(path.join(frontendPath, "assets"), { recursive: true });
    writeFileSync(path.join(frontendPath, "index.html"), html);
    writeFileSync(path.join(frontendPath, "sw.js"), "// test service worker");
    writeFileSync(path.join(frontendPath, "manifest.webmanifest"), "{}");
    writeFileSync(path.join(frontendPath, "assets", "app.js"), "export {};");

    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("GYM_AUTH_DISABLED", "true");
    vi.stubEnv("SERVE_FRONTEND", "true");
    vi.stubEnv("FRONTEND_ORIGINS", ` ${origin} , `);

    // Point only the app's build-path resolution at our disposable fixture.
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(backendPath);
    try {
        app = (await import("../../app.ts")).default;
    } finally {
        cwd.mockRestore();
    }
});

afterAll(() => {
    vi.unstubAllEnvs();
    if (fixtureRoot) {
        rmSync(fixtureRoot, { recursive: true, force: true });
    }
});

describe("Frontend serving", () => {
    it("serves the application shell with security and cache headers", async () => {
        const response = await request(app)
            .get("/")
            .set("Accept", "text/html")
            .set("Origin", origin)
            .expect(200);

        expect(response.text).toBe(html);
        expect(response.headers["cache-control"]).toBe("no-cache");
        expect(response.headers["content-security-policy"]).toContain("default-src 'self'");
        expect(response.headers["x-content-type-options"]).toBe("nosniff");
        expect(response.headers["access-control-allow-origin"]).toBe(origin);
    });

    it.each(["/sw.js", "/manifest.webmanifest"])(
        "prevents stale caching of %s",
        async (url) => {
            const response = await request(app).get(url).expect(200);
            expect(response.headers["cache-control"]).toBe("no-cache");
        }
    );

    it("serves existing frontend assets", async () => {
        const response = await request(app).get("/assets/app.js").expect(200);
        expect(response.text).toBe("export {};");
    });

    it("serves the shell for client-side navigation", async () => {
        const response = await request(app)
            .get("/workouts/today")
            .set("Accept", "text/html")
            .expect(200);

        expect(response.text).toBe(html);
        expect(response.headers["cache-control"]).toBe("no-cache");
    });

    it.each(["/assets/missing.js", "/assets/missing", "/missing.png", "/api/missing"])(
        "does not return the application shell for missing resources: %s",
        async (url) => {
            const response = await request(app)
                .get(url)
                .set("Accept", "text/html")
                .expect(404);

            expect(response.body.success).toBe(false);
            expect(response.headers["content-type"]).toContain("application/json");
        }
    );

    it("does not return HTML to a client requesting JSON", async () => {
        const response = await request(app)
            .get("/workouts/today")
            .set("Accept", "application/json")
            .expect(404);

        expect(response.body.success).toBe(false);
    });
});
