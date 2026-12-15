import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import { Types } from "mongoose";

import AuthSession from "../../models/authSession.model.ts";
import User from "../../models/user.model.ts";

import {
    createAuthSession,
    validateAuthSession,
    revokeAuthSession,
    revokeAllAuthSessions,
    revokeOtherAuthSessions,
    rotateAuthSession
} from "../../services/authSession.service.ts";

import { SESSION_CONFIG } from "../../config/session.ts";
import { hashToken } from "../../utils/oauthSecurity.ts";
import { UserRole, UserStatus } from "../../types/user.types.ts";

vi.mock("../../models/authSession.model.ts", () => ({
    default: {
        create: vi.fn(),
        findOne: vi.fn(),
        updateOne: vi.fn(),
        updateMany: vi.fn()
    }
}));

vi.mock("../../models/user.model.ts", () => ({
    default: {
        findOne: vi.fn(),
        exists: vi.fn()
    }
}));

const userId = new Types.ObjectId();
const sessionId = new Types.ObjectId();

const token = "a".repeat(43);

const createMockSession = () => ({
    _id: sessionId,
    userId,
    lastSeenAt: new Date(),
    expiresAt: new Date(
        Date.now() + SESSION_CONFIG.duration
    )
});

const createMockUser = () => ({
    _id: userId,
    role: UserRole.USER,
    status: UserStatus.ACTIVE
});

beforeEach(() => {

    vi.resetAllMocks();

    vi.mocked(AuthSession.create)
        .mockResolvedValue(createMockSession() as never);

    vi.mocked(AuthSession.findOne)
        .mockResolvedValue(createMockSession() as never);

    vi.mocked(AuthSession.updateOne)
        .mockResolvedValue({
            modifiedCount: 1
        } as never);

    vi.mocked(AuthSession.updateMany)
        .mockResolvedValue({
            modifiedCount: 3
        } as never);

    vi.mocked(User.findOne)
        .mockResolvedValue(createMockUser() as never);

    vi.mocked(User.exists)
        .mockResolvedValue({
            _id: userId
        } as never);
});

describe("Authentication Session Service", () => {

    // ==================== CREATE SESSION ====================

    describe("createAuthSession", () => {

        it("creates a valid session token", async () => {

            const session = await createAuthSession(userId);

            expect(session.token)
                .toMatch(/^[A-Za-z0-9_-]{43}$/);
        });

        it("stores only the hashed session token", async () => {

            const session = await createAuthSession(userId);

            expect(AuthSession.create)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        userId,
                        tokenHash: hashToken(session.token)
                    })
                );

            const stored = vi.mocked(AuthSession.create)
                .mock.calls[0]![0];

            expect(stored).not.toHaveProperty("token");
        });

        it("generates different tokens for separate sessions", async () => {

            const first = await createAuthSession(userId);
            const second = await createAuthSession(userId);

            expect(first.token).not.toBe(second.token);
        });

        it("sets the correct session expiration", async () => {

            const before = Date.now();

            const session = await createAuthSession(userId);

            const after = Date.now();

            expect(session.expiresAt.getTime())
                .toBeGreaterThanOrEqual(
                    before + SESSION_CONFIG.duration
                );

            expect(session.expiresAt.getTime())
                .toBeLessThanOrEqual(
                    after + SESSION_CONFIG.duration
                );
        });

        it("stores the browser user agent", async () => {

            await createAuthSession(
                userId,
                "Test Browser"
            );

            expect(AuthSession.create)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        userAgent: "Test Browser"
                    })
                );
        });

        it("limits user agent length", async () => {

            await createAuthSession(
                userId,
                "a".repeat(2000)
            );

            expect(AuthSession.create)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        userAgent: "a".repeat(1024)
                    })
                );
        });

        it("returns the session ID", async () => {

            const session = await createAuthSession(userId);

            expect(session.sessionId)
                .toBe(sessionId.toString());
        });

        it("propagates session creation errors", async () => {

            vi.mocked(AuthSession.create)
                .mockRejectedValueOnce(
                    new Error("Database unavailable")
                );

            await expect(
                createAuthSession(userId)
            ).rejects.toThrow("Database unavailable");
        });
    });


    // ==================== VALIDATE SESSION ====================

    describe("validateAuthSession", () => {

        it("returns authenticated session information", async () => {

            const result = await validateAuthSession(token);

            expect(result).toEqual({
                userId: userId.toString(),
                sessionId: sessionId.toString(),
                role: UserRole.USER,
                expiresAt: expect.any(Date)
            });
        });

        it("rejects malformed tokens", async () => {

            const result = await validateAuthSession("invalid");

            expect(result).toBeNull();

            expect(AuthSession.findOne)
                .not.toHaveBeenCalled();
        });

        it("queries only active and unexpired sessions", async () => {

            await validateAuthSession(token);

            expect(AuthSession.findOne)
                .toHaveBeenCalledWith({
                    tokenHash: hashToken(token),
                    revokedAt: null,
                    expiresAt: {
                        $gt: expect.any(Date)
                    }
                });
        });

        it("rejects unknown or inactive sessions", async () => {

            vi.mocked(AuthSession.findOne)
                .mockResolvedValueOnce(null);

            expect(await validateAuthSession(token))
                .toBeNull();

            expect(User.findOne)
                .not.toHaveBeenCalled();
        });

        it("queries only active user accounts", async () => {

            await validateAuthSession(token);

            expect(User.findOne)
                .toHaveBeenCalledWith({
                    _id: userId,
                    status: UserStatus.ACTIVE
                });
        });

        it("rejects missing or inactive users", async () => {

            vi.mocked(User.findOne)
                .mockResolvedValueOnce(null);

            expect(await validateAuthSession(token))
                .toBeNull();
        });

        it("updates outdated session activity", async () => {

            const session = createMockSession();

            session.lastSeenAt = new Date(
                Date.now() -
                SESSION_CONFIG.lastSeenUpdateInterval -
                1000
            );

            vi.mocked(AuthSession.findOne)
                .mockResolvedValueOnce(session as never);

            await validateAuthSession(token);

            expect(AuthSession.updateOne)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        _id: sessionId,
                        revokedAt: null
                    }),
                    {
                        $max: {
                            lastSeenAt: expect.any(Date)
                        }
                    }
                );
        });

        it("avoids unnecessary activity updates", async () => {

            await validateAuthSession(token);

            expect(AuthSession.updateOne)
                .not.toHaveBeenCalled();
        });

        it("does not expose session tokens or hashes", async () => {

            const result = await validateAuthSession(token);

            expect(result).not.toHaveProperty("token");
            expect(result).not.toHaveProperty("tokenHash");
        });
    });


    // ==================== REVOKE SINGLE SESSION ====================

    describe("revokeAuthSession", () => {

        it("revokes an owned session", async () => {

            const result = await revokeAuthSession(
                userId.toString(),
                sessionId.toString()
            );

            expect(result).toBe(true);

            expect(AuthSession.updateOne)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        _id: sessionId.toString(),
                        userId: userId.toString(),
                        revokedAt: null,
                        expiresAt: {
                            $gt: expect.any(Date)
                        }
                    }),
                    {
                        $set: {
                            revokedAt: expect.any(Date)
                        }
                    }
                );
        });

        it("rejects invalid user IDs", async () => {

            expect(
                await revokeAuthSession(
                    "invalid",
                    sessionId.toString()
                )
            ).toBe(false);

            expect(AuthSession.updateOne)
                .not.toHaveBeenCalled();
        });

        it("rejects invalid session IDs", async () => {

            expect(
                await revokeAuthSession(
                    userId.toString(),
                    "invalid"
                )
            ).toBe(false);

            expect(AuthSession.updateOne)
                .not.toHaveBeenCalled();
        });

        it("returns false when no owned active session matches", async () => {

            vi.mocked(AuthSession.updateOne)
                .mockResolvedValueOnce({
                    modifiedCount: 0
                } as never);

            const result = await revokeAuthSession(
                userId.toString(),
                sessionId.toString()
            );

            expect(result).toBe(false);
        });
    });


    // ==================== REVOKE ALL SESSIONS ====================

    describe("revokeAllAuthSessions", () => {

        it("revokes all active sessions belonging to the user", async () => {

            const result = await revokeAllAuthSessions(
                userId.toString()
            );

            expect(result).toBe(3);

            expect(AuthSession.updateMany)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        userId: userId.toString(),
                        revokedAt: null,
                        expiresAt: {
                            $gt: expect.any(Date)
                        }
                    }),
                    {
                        $set: {
                            revokedAt: expect.any(Date)
                        }
                    }
                );
        });

        it("rejects invalid user IDs", async () => {

            expect(
                await revokeAllAuthSessions("invalid")
            ).toBe(0);

            expect(AuthSession.updateMany)
                .not.toHaveBeenCalled();
        });
    });


    // ==================== REVOKE OTHER SESSIONS ====================

    describe("revokeOtherAuthSessions", () => {

        it("excludes the current session from revocation", async () => {

            const result = await revokeOtherAuthSessions(
                userId.toString(),
                sessionId.toString()
            );

            expect(result).toBe(3);

            expect(AuthSession.updateMany)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        userId: userId.toString(),
                        _id: {
                            $ne: sessionId.toString()
                        },
                        revokedAt: null,
                        expiresAt: {
                            $gt: expect.any(Date)
                        }
                    }),
                    {
                        $set: {
                            revokedAt: expect.any(Date)
                        }
                    }
                );
        });

        it("rejects invalid user IDs", async () => {

            expect(
                await revokeOtherAuthSessions(
                    "invalid",
                    sessionId.toString()
                )
            ).toBe(0);

            expect(AuthSession.updateMany)
                .not.toHaveBeenCalled();
        });

        it("rejects invalid current session IDs", async () => {

            expect(
                await revokeOtherAuthSessions(
                    userId.toString(),
                    "invalid"
                )
            ).toBe(0);

            expect(AuthSession.updateMany)
                .not.toHaveBeenCalled();
        });
    });


    // ==================== ROTATE SESSION ====================

    describe("rotateAuthSession", () => {

        it("creates a session when no previous token exists", async () => {

            const result = await rotateAuthSession(userId);

            expect(result.token).toBeDefined();

            expect(AuthSession.updateOne)
                .not.toHaveBeenCalled();

            expect(AuthSession.create)
                .toHaveBeenCalledOnce();
        });

        it("revokes the previous browser session", async () => {

            await rotateAuthSession(userId, token);

            expect(AuthSession.updateOne)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        tokenHash: hashToken(token),
                        revokedAt: null,
                        expiresAt: {
                            $gt: expect.any(Date)
                        }
                    }),
                    {
                        $set: {
                            revokedAt: expect.any(Date)
                        }
                    }
                );
        });

        it("generates a fresh session token", async () => {

            const result = await rotateAuthSession(
                userId,
                token
            );

            expect(result.token).not.toBe(token);
        });

        it("ignores malformed previous tokens", async () => {

            await rotateAuthSession(
                userId,
                "invalid"
            );

            expect(AuthSession.updateOne)
                .not.toHaveBeenCalled();

            expect(AuthSession.create)
                .toHaveBeenCalledOnce();
        });

        it("rejects inactive user accounts", async () => {

            vi.mocked(User.exists)
                .mockResolvedValueOnce(null);

            await expect(
                rotateAuthSession(userId, token)
            ).rejects.toThrow("Account is not active");

            expect(AuthSession.create)
                .not.toHaveBeenCalled();

            expect(AuthSession.updateOne)
                .not.toHaveBeenCalled();
        });

        it("revokes the old session before creating a new one", async () => {

            await rotateAuthSession(userId, token);

            const revokeOrder = vi.mocked(AuthSession.updateOne)
                .mock.invocationCallOrder[0]!;

            const createOrder = vi.mocked(AuthSession.create)
                .mock.invocationCallOrder[0]!;

            expect(revokeOrder).toBeLessThan(createOrder);
        });
    });
});