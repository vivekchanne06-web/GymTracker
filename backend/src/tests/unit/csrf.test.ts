import {
    describe,
    it,
    expect,
    vi
} from "vitest";

import type { Request, Response } from "express";

import {
    createCsrfMiddleware
} from "../../middleware/csrf.middleware.ts";

const trustedOrigin = "http://localhost:5173";

const middleware = createCsrfMiddleware([
    trustedOrigin,
    "https://gymtracker.example.com"
]);

const createRequest = (
    method: string,
    origin?: string
): Request => {

    return {
        method,
        get: vi.fn((header: string) =>
            header.toLowerCase() === "origin"
                ? origin
                : undefined
        )
    } as unknown as Request;
};

const createResponse = () => {

    const res = {
        status: vi.fn(),
        json: vi.fn()
    };

    res.status.mockReturnValue(res);

    return res;
};

describe("CSRF Protection", () => {

    it.each([
        "GET",
        "HEAD",
        "OPTIONS"
    ])("allows safe method %s without origin", (method) => {

        const next = vi.fn();
        const res = createResponse();

        middleware(
            createRequest(method),
            res as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
        expect(res.status).not.toHaveBeenCalled();
    });

    it.each([
        "POST",
        "PUT",
        "PATCH",
        "DELETE"
    ])("allows trusted origin for %s", (method) => {

        const next = vi.fn();
        const res = createResponse();

        middleware(
            createRequest(method, trustedOrigin),
            res as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
        expect(res.status).not.toHaveBeenCalled();
    });

    it.each([
        "POST",
        "PUT",
        "PATCH",
        "DELETE"
    ])("rejects missing origin for %s", (method) => {

        const next = vi.fn();
        const res = createResponse();

        middleware(
            createRequest(method),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it.each([
        "https://malicious.example.com",
        "http://localhost:3000",
        "http://localhost:5174",
        "https://localhost:5173",
        "http://localhost:5173.evil.example.com",
        "null"
    ])("rejects untrusted origin: %s", (origin) => {

        const next = vi.fn();
        const res = createResponse();

        middleware(
            createRequest("POST", origin),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);

        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Request origin is not trusted"
        });

        expect(next).not.toHaveBeenCalled();
    });

    it("supports multiple trusted origins", () => {

        const next = vi.fn();

        middleware(
            createRequest(
                "POST",
                "https://gymtracker.example.com"
            ),
            createResponse() as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
    });

    it("handles lowercase HTTP methods", () => {

        const next = vi.fn();

        middleware(
            createRequest("get"),
            createResponse() as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
    });

    it("rejects unsafe requests with an empty allowlist", () => {

        const next = vi.fn();
        const res = createResponse();

        createCsrfMiddleware([])(
            createRequest("POST", trustedOrigin),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it("rejects invalid origin configuration", () => {

        expect(() =>
            createCsrfMiddleware(["invalid-origin"])
        ).toThrow();
    });

    it("rejects unknown HTTP methods without origin", () => {

        const next = vi.fn();
        const res = createResponse();

        middleware(
            createRequest("CUSTOM"),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });
});