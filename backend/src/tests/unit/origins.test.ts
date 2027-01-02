import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import {
    getTrustedOrigins
} from "../../config/origins.ts";

beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("FRONTEND_ORIGINS", "http://localhost:5173");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("Trusted Origin Configuration", () => {

    it("accepts a valid development origin", () => {

        expect(getTrustedOrigins()).toEqual([
            "http://localhost:5173"
        ]);
    });

    it("supports multiple origins", () => {

        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "http://localhost:5173,https://gymtracker.example.com"
        );

        expect(getTrustedOrigins()).toEqual([
            "http://localhost:5173",
            "https://gymtracker.example.com"
        ]);
    });

    it("removes surrounding whitespace", () => {

        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "  http://localhost:5173  "
        );

        expect(getTrustedOrigins()).toEqual([
            "http://localhost:5173"
        ]);
    });

    it("removes duplicate origins", () => {

        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "http://localhost:5173,http://localhost:5173/"
        );

        expect(getTrustedOrigins()).toEqual([
            "http://localhost:5173"
        ]);
    });

    it("normalizes trailing slashes", () => {

        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "http://localhost:5173/"
        );

        expect(getTrustedOrigins()).toEqual([
            "http://localhost:5173"
        ]);
    });

    it("rejects missing configuration", () => {

        vi.stubEnv("FRONTEND_ORIGINS", undefined);

        expect(() => getTrustedOrigins())
            .toThrow("FRONTEND_ORIGINS is required");
    });

    it("rejects empty configuration", () => {

        vi.stubEnv("FRONTEND_ORIGINS", "   ");

        expect(() => getTrustedOrigins())
            .toThrow("FRONTEND_ORIGINS is required");
    });

    it("rejects an empty origin list", () => {

        vi.stubEnv("FRONTEND_ORIGINS", ", ,");

        expect(() => getTrustedOrigins())
            .toThrow("No trusted origins configured");
    });

    it.each([
        "*",
        "invalid-origin",
        "null",
        "ftp://example.com",
        "https://example.com/dashboard",
        "https://example.com?token=test",
        "https://example.com#section",
        "https://user@example.com",
        "https://user:password@example.com"
    ])("rejects invalid origin: %s", (origin) => {

        vi.stubEnv("FRONTEND_ORIGINS", origin);

        expect(() => getTrustedOrigins()).toThrow();
    });

    it("rejects HTTP origins in production", () => {

        vi.stubEnv("NODE_ENV", "production");

        expect(() => getTrustedOrigins())
            .toThrow("Production origins must use HTTPS");
    });

    it("accepts HTTPS origins in production", () => {

        vi.stubEnv("NODE_ENV", "production");

        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "https://gymtracker.example.com"
        );

        expect(getTrustedOrigins()).toEqual([
            "https://gymtracker.example.com"
        ]);
    });

    it("rejects mixed secure and insecure production origins", () => {

        vi.stubEnv("NODE_ENV", "production");

        vi.stubEnv(
            "FRONTEND_ORIGINS",
            "https://gymtracker.example.com,http://localhost:5173"
        );

        expect(() => getTrustedOrigins())
            .toThrow("Production origins must use HTTPS");
    });
});