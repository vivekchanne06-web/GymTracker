import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import type { Request, Response } from "express";

import {
    googleLogin,
    googleCallback,
    getCurrentSession,
    logout
} from "../../controllers/auth.controller.ts";

const mocks = vi.hoisted(() => ({
    createOAuthTransaction: vi.fn(),
    consumeOAuthTransaction: vi.fn(),
    generateGoogleAuthUrl: vi.fn(),
    verifyGoogleIdentity: vi.fn(),
    findOrCreateGoogleUser: vi.fn(),
    rotateAuthSession: vi.fn(),
    validateAuthSession: vi.fn(),
    revokeAuthSession: vi.fn(),

    setOAuthCookie: vi.fn(),
    getOAuthCookie: vi.fn(),
    clearOAuthCookie: vi.fn(),

    setSessionCookie: vi.fn(),
    getSessionCookie: vi.fn(),
    clearSessionCookie: vi.fn()
}));

vi.mock("../../config/googleOAuth.ts", () => ({
    getGoogleOAuthConfig: () => ({
        frontendUrl: "http://localhost:5173"
    })
}));

vi.mock("../../services/oauthTransaction.service.ts", () => ({
    createOAuthTransaction: mocks.createOAuthTransaction,
    consumeOAuthTransaction: mocks.consumeOAuthTransaction
}));

vi.mock("../../services/googleOAuth.service.ts", () => ({
    generateGoogleAuthUrl: mocks.generateGoogleAuthUrl,
    verifyGoogleIdentity: mocks.verifyGoogleIdentity
}));

vi.mock("../../services/authUser.service.ts", () => ({
    findOrCreateGoogleUser: mocks.findOrCreateGoogleUser
}));

vi.mock("../../services/authSession.service.ts", () => ({
    rotateAuthSession: mocks.rotateAuthSession,
    validateAuthSession: mocks.validateAuthSession,
    revokeAuthSession: mocks.revokeAuthSession
}));

vi.mock("../../utils/authCookies.ts", () => ({
    setOAuthCookie: mocks.setOAuthCookie,
    getOAuthCookie: mocks.getOAuthCookie,
    clearOAuthCookie: mocks.clearOAuthCookie,

    setSessionCookie: mocks.setSessionCookie,
    getSessionCookie: mocks.getSessionCookie,
    clearSessionCookie: mocks.clearSessionCookie
}));

const frontendUrl = "http://localhost:5173";

const successUrl = `${frontendUrl}/auth/success`;

const failureUrl =
    `${frontendUrl}/login?error=authentication_failed`;

const userId = "507f1f77bcf86cd799439011";
const sessionId = "507f1f77bcf86cd799439012";

const state = "a".repeat(43);
const nonce = "b".repeat(43);
const browserBinding = "c".repeat(43);
const codeVerifier = "d".repeat(43);
const codeChallenge = "e".repeat(43);
const token = "f".repeat(43);

const expiresAt = new Date("2030-01-01");

const identity = {
    googleId: "google-user-123",
    name: "Test User",
    email: "test@example.com"
};

const session = {
    userId,
    sessionId,
    role: "user",
    expiresAt
};

const createRequest = (
    query: Record<string, unknown> = {}
): Request => {

    return {
        query,
        get: vi.fn().mockReturnValue("Test Browser")
    } as unknown as Request;
};

const createResponse = () => {

    const res = {
        status: vi.fn(),
        json: vi.fn(),
        redirect: vi.fn()
    };

    res.status.mockReturnValue(res);

    return res;
};

beforeEach(() => {

    vi.resetAllMocks();

    mocks.createOAuthTransaction.mockResolvedValue({
        state,
        nonce,
        codeChallenge,
        browserBinding,
        expiresAt
    });

    mocks.generateGoogleAuthUrl.mockReturnValue(
        "https://accounts.google.com/test"
    );

    mocks.getOAuthCookie.mockReturnValue(browserBinding);

    mocks.consumeOAuthTransaction.mockResolvedValue({
        nonce,
        codeVerifier
    });

    mocks.verifyGoogleIdentity.mockResolvedValue(identity);

    mocks.findOrCreateGoogleUser.mockResolvedValue({
        user: { _id: userId },
        isNewUser: true
    });

    mocks.getSessionCookie.mockReturnValue(token);

    mocks.rotateAuthSession.mockResolvedValue({
        sessionId,
        token,
        expiresAt
    });

    mocks.validateAuthSession.mockResolvedValue(session);

    mocks.revokeAuthSession.mockResolvedValue(true);
});

describe("Authentication Controller", () => {

    // ==================== GOOGLE LOGIN ====================

    describe("googleLogin", () => {

        it("creates an OAuth transaction", async () => {

            const res = createResponse();

            await googleLogin(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.createOAuthTransaction)
                .toHaveBeenCalledOnce();
        });

        it("sets the OAuth browser binding cookie", async () => {

            const res = createResponse();

            await googleLogin(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.setOAuthCookie)
                .toHaveBeenCalledWith(res, browserBinding);
        });

        it("redirects to Google authorization", async () => {

            const res = createResponse();

            await googleLogin(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.generateGoogleAuthUrl)
                .toHaveBeenCalledWith(
                    state,
                    nonce,
                    codeChallenge
                );

            expect(res.redirect).toHaveBeenCalledWith(
                "https://accounts.google.com/test"
            );
        });

        it("handles OAuth initialization failures", async () => {

            mocks.createOAuthTransaction.mockRejectedValueOnce(
                new Error("Database unavailable")
            );

            const res = createResponse();

            await googleLogin(
                createRequest(),
                res as unknown as Response
            );

            expect(res.status).toHaveBeenCalledWith(500);

            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: "Unable to initiate Google sign-in"
            });
        });
    });


    // ==================== GOOGLE CALLBACK ====================

    describe("googleCallback", () => {

        const validQuery = {
            code: "authorization-code",
            state
        };

        it("rejects missing OAuth state", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest({
                    code: "authorization-code"
                }),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.consumeOAuthTransaction)
                .not.toHaveBeenCalled();
        });

        it("rejects missing browser binding cookies", async () => {

            mocks.getOAuthCookie.mockReturnValue(null);

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.consumeOAuthTransaction)
                .not.toHaveBeenCalled();
        });

        it("rejects invalid or expired transactions", async () => {

            mocks.consumeOAuthTransaction
                .mockResolvedValue(null);

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.verifyGoogleIdentity)
                .not.toHaveBeenCalled();
        });

        it("rejects Google authorization errors", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest({
                    state,
                    error: "access_denied"
                }),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.verifyGoogleIdentity)
                .not.toHaveBeenCalled();
        });

        it("rejects missing authorization codes", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest({ state }),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.verifyGoogleIdentity)
                .not.toHaveBeenCalled();
        });

        it("consumes the OAuth transaction", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(mocks.consumeOAuthTransaction)
                .toHaveBeenCalledWith(state, browserBinding);
        });

        it("verifies Google identity using PKCE and nonce", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(mocks.verifyGoogleIdentity)
                .toHaveBeenCalledWith(
                    "authorization-code",
                    codeVerifier,
                    nonce
                );
        });

        it("finds or creates the verified user", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(mocks.findOrCreateGoogleUser)
                .toHaveBeenCalledWith(identity);
        });

        it("rotates the previous browser session", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(mocks.rotateAuthSession)
                .toHaveBeenCalledWith(
                    userId,
                    token,
                    "Test Browser"
                );
        });

        it("sets the authenticated session cookie", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(mocks.setSessionCookie)
                .toHaveBeenCalledWith(
                    res,
                    token,
                    expiresAt
                );
        });

        it("clears the temporary OAuth cookie", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(mocks.clearOAuthCookie)
                .toHaveBeenCalledWith(res);
        });

        it("redirects successfully authenticated users", async () => {

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(successUrl);

            expect(res.json).not.toHaveBeenCalled();
        });

        it("handles Google identity verification failures", async () => {

            mocks.verifyGoogleIdentity.mockRejectedValueOnce(
                new Error("Invalid identity")
            );

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.rotateAuthSession)
                .not.toHaveBeenCalled();

            expect(mocks.setSessionCookie)
                .not.toHaveBeenCalled();
        });

        it("handles inactive user accounts", async () => {

            mocks.findOrCreateGoogleUser.mockRejectedValueOnce(
                new Error("Account is not active")
            );

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.rotateAuthSession)
                .not.toHaveBeenCalled();
        });

        it("handles session creation failures", async () => {

            mocks.rotateAuthSession.mockRejectedValueOnce(
                new Error("Database unavailable")
            );

            const res = createResponse();

            await googleCallback(
                createRequest(validQuery),
                res as unknown as Response
            );

            expect(res.redirect)
                .toHaveBeenCalledWith(failureUrl);

            expect(mocks.setSessionCookie)
                .not.toHaveBeenCalled();
        });
    });


    // ==================== CURRENT SESSION ====================

    describe("getCurrentSession", () => {

        it("rejects requests without session cookies", async () => {

            mocks.getSessionCookie.mockReturnValue(null);

            const res = createResponse();

            await getCurrentSession(
                createRequest(),
                res as unknown as Response
            );

            expect(res.status).toHaveBeenCalledWith(401);

            expect(mocks.validateAuthSession)
                .not.toHaveBeenCalled();
        });

        it("rejects invalid or expired sessions", async () => {

            mocks.validateAuthSession.mockResolvedValue(null);

            const res = createResponse();

            await getCurrentSession(
                createRequest(),
                res as unknown as Response
            );

            expect(res.status).toHaveBeenCalledWith(401);

            expect(mocks.clearSessionCookie)
                .toHaveBeenCalledWith(res);
        });

        it("returns authenticated session information", async () => {

            const res = createResponse();

            await getCurrentSession(
                createRequest(),
                res as unknown as Response
            );

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith({
                success: true,
                data: session
            });
        });
    });


    // ==================== LOGOUT ====================

    describe("logout", () => {

        it("revokes the current authenticated session", async () => {

            const res = createResponse();

            await logout(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.revokeAuthSession)
                .toHaveBeenCalledWith(userId, sessionId);
        });

        it("clears the authentication cookie", async () => {

            const res = createResponse();

            await logout(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.clearSessionCookie)
                .toHaveBeenCalledWith(res);

            expect(res.status).toHaveBeenCalledWith(200);
        });

        it("handles logout without a session cookie", async () => {

            mocks.getSessionCookie.mockReturnValue(null);

            const res = createResponse();

            await logout(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.revokeAuthSession)
                .not.toHaveBeenCalled();

            expect(mocks.clearSessionCookie)
                .toHaveBeenCalledWith(res);

            expect(res.status).toHaveBeenCalledWith(200);
        });

        it("handles logout with an invalid session", async () => {

            mocks.validateAuthSession.mockResolvedValue(null);

            const res = createResponse();

            await logout(
                createRequest(),
                res as unknown as Response
            );

            expect(mocks.revokeAuthSession)
                .not.toHaveBeenCalled();

            expect(mocks.clearSessionCookie)
                .toHaveBeenCalledWith(res);

            expect(res.status).toHaveBeenCalledWith(200);
        });
    });
});