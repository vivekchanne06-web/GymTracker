import {
    describe,
    it,
    expect,
    vi,
    afterEach
} from "vitest";

import type { Request, Response } from "express";

import {
    setSessionCookie,
    getSessionCookie,
    clearSessionCookie,
    setOAuthCookie,
    getOAuthCookie,
    clearOAuthCookie,
    OAUTH_COOKIE_NAME
} from "../../utils/authCookies.ts";

import { SESSION_CONFIG } from "../../config/session.ts";

import {
    OAUTH_TRANSACTION_DURATION
} from "../../config/googleOAuth.ts";

const token = "a".repeat(43);

const createRequest = (cookie?: string): Request => {
    return {
        headers: { cookie }
    } as Request;
};

const createResponse = () => {
    return {
        cookie: vi.fn(),
        clearCookie: vi.fn()
    };
};

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("Authentication Cookies", () => {

    // ==================== SESSION COOKIE ====================

    describe("Session Cookie", () => {

        it("sets an HttpOnly session cookie", () => {

            vi.stubEnv("NODE_ENV", "development");

            const res = createResponse();
            const expiresAt = new Date(Date.now() + 60000);

            setSessionCookie(
                res as unknown as Response,
                token,
                expiresAt
            );

            expect(res.cookie).toHaveBeenCalledWith(
                SESSION_CONFIG.cookieName,
                token,
                {
                    httpOnly: true,
                    secure: false,
                    sameSite: "lax",
                    path: "/",
                    expires: expiresAt
                }
            );
        });

        it("enables secure cookies in production", () => {

            vi.stubEnv("NODE_ENV", "production");

            const res = createResponse();

            setSessionCookie(
                res as unknown as Response,
                token,
                new Date()
            );

            expect(res.cookie).toHaveBeenCalledWith(
                SESSION_CONFIG.cookieName,
                token,
                expect.objectContaining({
                    secure: true
                })
            );
        });

        it("reads a valid session cookie", () => {

            const req = createRequest(
                `${SESSION_CONFIG.cookieName}=${token}`
            );

            expect(getSessionCookie(req)).toBe(token);
        });

        it("returns null when cookie is missing", () => {
            expect(getSessionCookie(createRequest()))
                .toBeNull();
        });

        it("rejects malformed session tokens", () => {

            const req = createRequest(
                `${SESSION_CONFIG.cookieName}=invalid`
            );

            expect(getSessionCookie(req)).toBeNull();
        });

        it("rejects duplicate session cookies", () => {

            const name = SESSION_CONFIG.cookieName;

            const req = createRequest(
                `${name}=${token}; ${name}=${token}`
            );

            expect(getSessionCookie(req)).toBeNull();
        });

        it("reads session cookie among other cookies", () => {

            const req = createRequest(
                `theme=dark; ${SESSION_CONFIG.cookieName}=${token}`
            );

            expect(getSessionCookie(req)).toBe(token);
        });

        it("clears the session cookie", () => {

            const res = createResponse();

            clearSessionCookie(res as unknown as Response);

            expect(res.clearCookie).toHaveBeenCalledWith(
                SESSION_CONFIG.cookieName,
                expect.objectContaining({
                    httpOnly: true,
                    sameSite: "lax",
                    path: "/"
                })
            );
        });
    });


    // ==================== OAUTH COOKIE ====================

    describe("OAuth Cookie", () => {

        it("sets a temporary HttpOnly OAuth cookie", () => {

            vi.stubEnv("NODE_ENV", "development");

            const res = createResponse();

            setOAuthCookie(
                res as unknown as Response,
                token
            );

            expect(res.cookie).toHaveBeenCalledWith(
                OAUTH_COOKIE_NAME,
                token,
                {
                    httpOnly: true,
                    secure: false,
                    sameSite: "lax",
                    path: "/api/v1/auth/google",
                    maxAge: OAUTH_TRANSACTION_DURATION
                }
            );
        });

        it("enables secure OAuth cookies in production", () => {

            vi.stubEnv("NODE_ENV", "production");

            const res = createResponse();

            setOAuthCookie(
                res as unknown as Response,
                token
            );

            expect(res.cookie).toHaveBeenCalledWith(
                OAUTH_COOKIE_NAME,
                token,
                expect.objectContaining({
                    secure: true
                })
            );
        });

        it("reads a valid OAuth cookie", () => {

            const req = createRequest(
                `${OAUTH_COOKIE_NAME}=${token}`
            );

            expect(getOAuthCookie(req)).toBe(token);
        });

        it("returns null when OAuth cookie is missing", () => {
            expect(getOAuthCookie(createRequest()))
                .toBeNull();
        });

        it("rejects malformed OAuth tokens", () => {

            const req = createRequest(
                `${OAUTH_COOKIE_NAME}=invalid`
            );

            expect(getOAuthCookie(req)).toBeNull();
        });

        it("rejects duplicate OAuth cookies", () => {

            const req = createRequest(
                `${OAUTH_COOKIE_NAME}=${token}; ${OAUTH_COOKIE_NAME}=${token}`
            );

            expect(getOAuthCookie(req)).toBeNull();
        });

        it("clears OAuth cookie using the correct path", () => {

            const res = createResponse();

            clearOAuthCookie(res as unknown as Response);

            expect(res.clearCookie).toHaveBeenCalledWith(
                OAUTH_COOKIE_NAME,
                expect.objectContaining({
                    httpOnly: true,
                    sameSite: "lax",
                    path: "/api/v1/auth/google"
                })
            );
        });
    });
});