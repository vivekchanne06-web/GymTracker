import {
    afterEach,
    describe,
    expect,
    it,
    vi
} from "vitest";

import request from "supertest";

import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync
} from "node:fs";
import path from "node:path";
import os from "node:os";


describe("Frontend serving", () => {

    const originalCwd = process.cwd();
    let tempRoot: string;

    afterEach(() => {

        process.chdir(originalCwd);
        vi.unstubAllEnvs();
        vi.resetModules();

        if (tempRoot) {
            rmSync(tempRoot, { recursive: true, force: true });
        }

    });


    it("serves the frontend with security headers and a client-side fallback", async () => {

        tempRoot = mkdtempSync(path.join(os.tmpdir(), "gymtracker-app-"));

        const backendPath = path.join(tempRoot, "backend");
        const frontendPath = path.join(tempRoot, "frontend", "dist");

        mkdirSync(backendPath, { recursive: true });
        mkdirSync(path.join(frontendPath, "assets"), { recursive: true });
        writeFileSync(
            path.join(frontendPath, "index.html"),
            "<html><body>GymTracker</body></html>"
        );
        writeFileSync(
            path.join(frontendPath, "assets", "app.js"),
            "console.log('GymTracker');"
        );

        process.chdir(backendPath);
        vi.stubEnv("NODE_ENV", "test");
        vi.stubEnv("SERVE_FRONTEND", "true");
        vi.stubEnv("GYM_AUTH_DISABLED", "true");
        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "https://gymtracker.example, https://app.gymtracker.example"
        );

        const { default: app } = await import("../../app.ts");

        const healthResponse = await request(app)
            .get("/health");

        expect(healthResponse.status).toBe(200);
        expect(healthResponse.headers["cache-control"])
            .toBe("no-store");

        const apiResponse = await request(app)
            .get("/api/auth/session");

        expect(apiResponse.status).toBe(200);
        expect(apiResponse.headers["cache-control"])
            .toBe("no-store");

        const frontendResponse = await request(app)
            .get("/")
            .set("Accept", "text/html");

        expect(frontendResponse.status).toBe(200);
        expect(frontendResponse.text).toContain("GymTracker");
        expect(frontendResponse.headers["content-security-policy"])
            .toContain("default-src 'self'");
        expect(frontendResponse.headers["cache-control"])
            .toBe("no-cache");
        expect(frontendResponse.headers["x-content-type-options"])
            .toBe("nosniff");

        const assetResponse = await request(app)
            .get("/assets/app.js");

        expect(assetResponse.status).toBe(200);
        expect(assetResponse.text).toContain("console.log");
        expect(assetResponse.headers["content-security-policy"])
            .toContain("frame-ancestors 'none'");

        const fallbackResponse = await request(app)
            .get("/workouts/plan")
            .set("Accept", "text/html");

        expect(fallbackResponse.status).toBe(200);
        expect(fallbackResponse.text).toContain("GymTracker");

        const missingAssetResponse = await request(app)
            .get("/assets/missing")
            .set("Accept", "text/html");

        expect(missingAssetResponse.status).toBe(404);

        const nonHtmlResponse = await request(app)
            .get("/workouts/plan")
            .set("Accept", "application/json");

        expect(nonHtmlResponse.status).toBe(404);
        expect(nonHtmlResponse.body.success).toBe(false);

    });

});
