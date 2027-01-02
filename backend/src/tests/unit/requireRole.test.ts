import {
    describe,
    it,
    expect,
    vi
} from "vitest";

import type {
    Request,
    Response
} from "express";

import {
    requireRole
} from "../../middleware/requireRole.middleware.ts";

import { UserRole } from "../../types/user.types.ts";

const createRequest = (role?: UserRole): Request => {

    return {
        auth: role === undefined
            ? undefined
            : {
                userId: "507f1f77bcf86cd799439011",
                sessionId: "507f1f77bcf86cd799439012",
                role,
                expiresAt: new Date("2030-01-01")
            }
    } as Request;
};

const createResponse = () => {

    const res = {
        status: vi.fn(),
        json: vi.fn()
    };

    res.status.mockReturnValue(res);

    return res;
};

describe("Role-Based Authorization", () => {

    it("rejects unauthenticated requests", () => {

        const res = createResponse();
        const next = vi.fn();

        requireRole(UserRole.ADMIN)(
            createRequest(),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(401);

        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Authentication required"
        });

        expect(next).not.toHaveBeenCalled();
    });

    it("allows users with the required role", () => {

        const next = vi.fn();
        const res = createResponse();

        requireRole(UserRole.USER)(
            createRequest(UserRole.USER),
            res as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();

        expect(res.status).not.toHaveBeenCalled();
    });

    it("allows administrators to access admin routes", () => {

        const next = vi.fn();

        requireRole(UserRole.ADMIN)(
            createRequest(UserRole.ADMIN),
            createResponse() as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
    });

    it("rejects users without the required role", () => {

        const res = createResponse();
        const next = vi.fn();

        requireRole(UserRole.ADMIN)(
            createRequest(UserRole.USER),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);

        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Insufficient permissions"
        });

        expect(next).not.toHaveBeenCalled();
    });

    it.each([
        UserRole.USER,
        UserRole.ADMIN
    ])("supports multiple allowed roles: %s", (role) => {

        const next = vi.fn();

        requireRole(
            UserRole.USER,
            UserRole.ADMIN
        )(
            createRequest(role),
            createResponse() as unknown as Response,
            next
        );

        expect(next).toHaveBeenCalledExactlyOnceWith();
    });

    it("denies access when no roles are configured", () => {

        const res = createResponse();
        const next = vi.fn();

        requireRole()(
            createRequest(UserRole.ADMIN),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
    });

    it("does not trust client-supplied roles", () => {

        const req = createRequest(UserRole.USER);

        req.body = {
            role: UserRole.ADMIN
        };

        const res = createResponse();
        const next = vi.fn();

        requireRole(UserRole.ADMIN)(
            req,
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
    });

    it("does not grant implicit administrator access", () => {

        const res = createResponse();
        const next = vi.fn();

        requireRole(UserRole.USER)(
            createRequest(UserRole.ADMIN),
            res as unknown as Response,
            next
        );

        expect(res.status).toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
    });
});