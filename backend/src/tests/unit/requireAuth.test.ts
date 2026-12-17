import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    requireAuth
} from "../../middleware/requireAuth.middleware.ts";

import { UserRole } from "../../types/user.types.ts";

const mocks = vi.hoisted(() => ({
    validateAuthSession: vi.fn(),
    getSessionCookie: vi.fn(),
    clearSessionCookie: vi.fn()
}));

vi.mock("../../services/authSession.service.ts", () => ({
    validateAuthSession: mocks.validateAuthSession
}));

vi.mock("../../utils/authCookies.ts", () => ({
    getSessionCookie: mocks.getSessionCookie,
    clearSessionCookie: mocks.clearSessionCookie
}));

const token = "a".repeat(43);

const session = {
    userId: "507f1f77bcf86cd799439011",
    sessionId: "507f1f77bcf86cd799439012",
    role: UserRole.USER,
    expiresAt: new Date("2030-01-01")
};

const createRequest = (): Request => {
    return {} as Request;
};

const createResponse = () => {
    const res = {
        status: vi.fn(),
        json: vi.fn()
    };

    res.status.mockReturnValue(res);

    return res;
};

beforeEach(() => {
    vi.resetAllMocks();

    mocks.getSessionCookie.mockReturnValue(token);

    mocks.validateAuthSession.mockResolvedValue(session);
});

describe("Authentication Middleware", () => {

    it("rejects requests without a session cookie", async () => {

        mocks.getSessionCookie.mockReturnValue(null);

        const req = createRequest();
        const res = createResponse();
        const next = vi.fn();

        await requireAuth(
            req,
            res as unknown as Response,
            next as NextFunction
        );

        expect(res.status).toHaveBeenCalledWith(401);

        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Authentication required"
        });

        expect(next).not.toHaveBeenCalled();

        expect(mocks.validateAuthSession)
            .not.toHaveBeenCalled();
    });

    it("validates the session token", async () => {

        await requireAuth(
            createRequest(),
            createResponse() as unknown as Response,
            vi.fn()
        );

        expect(mocks.validateAuthSession)
            .toHaveBeenCalledWith(token);
    });

    it("rejects invalid or expired sessions", async () => {

        mocks.validateAuthSession.mockResolvedValue(null);

        const req = createRequest();
        const res = createResponse();
        const next = vi.fn();

        await requireAuth(
            req,
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(401);

        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Invalid or expired session"
        });

        expect(req.auth).toBeUndefined();

        expect(next).not.toHaveBeenCalled();
    });

    it("clears invalid session cookies", async () => {

        mocks.validateAuthSession.mockResolvedValue(null);

        const res = createResponse();

        await requireAuth(
            createRequest(),
            res as unknown as Response,
            vi.fn()
        );

        expect(mocks.clearSessionCookie)
            .toHaveBeenCalledWith(res);
    });

    it("attaches authenticated user context", async () => {

        const req = createRequest();

        await requireAuth(
            req,
            createResponse() as unknown as Response,
            vi.fn()
        );

        expect(req.auth).toEqual(session);
    });

    it("allows authenticated requests to continue", async () => {

        const next = vi.fn();

        await requireAuth(
            createRequest(),
            createResponse() as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
    });

    it("does not trust client-supplied user identity", async () => {

        const req = {
            body: {
                userId: "another-user",
                role: UserRole.ADMIN
            },
            query: {
                userId: "another-user"
            }
        } as unknown as Request;

        await requireAuth(
            req,
            createResponse() as unknown as Response,
            vi.fn()
        );

        expect(req.auth?.userId).toBe(session.userId);

        expect(req.auth?.role).toBe(UserRole.USER);
    });

    it("does not expose session tokens in auth context", async () => {

        const req = createRequest();

        await requireAuth(
            req,
            createResponse() as unknown as Response,
            vi.fn()
        );

        expect(req.auth).not.toHaveProperty("token");

        expect(req.auth).not.toHaveProperty("tokenHash");
    });

    it("forwards database errors to the error handler", async () => {

        const error = new Error("Database unavailable");

        mocks.validateAuthSession.mockRejectedValue(error);

        const req = createRequest();
        const res = createResponse();
        const next = vi.fn();

        await requireAuth(
            req,
            res as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledWith(error);

        expect(req.auth).toBeUndefined();

        expect(res.status).not.toHaveBeenCalled();
    });
});