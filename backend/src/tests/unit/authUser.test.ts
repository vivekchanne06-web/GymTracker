import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import User from "../../models/user.model.ts";

import {
    findOrCreateGoogleUser
} from "../../services/authUser.service.ts";

import {
    UserRole,
    UserStatus
} from "../../types/user.types.ts";

vi.mock("../../models/user.model.ts", () => ({
    default: {
        findOne: vi.fn(),
        exists: vi.fn(),
        create: vi.fn()
    }
}));

const identity = {
    googleId: "google-user-123",
    name: "Test User",
    email: "Test@Example.com",
    avatarUrl: "https://example.com/avatar.png"
};

const createMockUser = (
    status = UserStatus.ACTIVE
) => ({
    _id: "507f1f77bcf86cd799439011",
    googleId: identity.googleId,
    name: identity.name,
    email: identity.email,
    normalizedEmail: "test@example.com",
    role: UserRole.USER,
    status,
    lastLoginAt: new Date(),
    save: vi.fn().mockResolvedValue(undefined)
});

beforeEach(() => {

    vi.resetAllMocks();

    vi.mocked(User.findOne)
        .mockResolvedValue(null);

    vi.mocked(User.exists)
        .mockResolvedValue(null);
});

describe("User Identity Management", () => {

    // ==================== REGISTRATION ====================

    describe("New User Registration", () => {

        it("creates a new user on first Google sign-in", async () => {

            const user = createMockUser();

            vi.mocked(User.create)
                .mockResolvedValue(user as never);

            const result = await findOrCreateGoogleUser(identity);

            expect(result.user).toBe(user);
            expect(result.isNewUser).toBe(true);
        });

        it("normalizes the email address", async () => {

            vi.mocked(User.create)
                .mockResolvedValue(createMockUser() as never);

            await findOrCreateGoogleUser(identity);

            expect(User.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    normalizedEmail: "test@example.com"
                })
            );
        });

        it("assigns the default user role", async () => {

            vi.mocked(User.create)
                .mockResolvedValue(createMockUser() as never);

            await findOrCreateGoogleUser(identity);

            expect(User.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    role: UserRole.USER
                })
            );
        });

        it("creates an active account", async () => {

            vi.mocked(User.create)
                .mockResolvedValue(createMockUser() as never);

            await findOrCreateGoogleUser(identity);

            expect(User.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    status: UserStatus.ACTIVE
                })
            );
        });

        it("records email verification and login timestamps", async () => {

            vi.mocked(User.create)
                .mockResolvedValue(createMockUser() as never);

            await findOrCreateGoogleUser(identity);

            expect(User.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    emailVerifiedAt: expect.any(Date),
                    lastLoginAt: expect.any(Date)
                })
            );
        });

        it("rejects email conflicts with another account", async () => {

            vi.mocked(User.exists)
                .mockResolvedValue({
                    _id: "another-user"
                } as never);

            await expect(
                findOrCreateGoogleUser(identity)
            ).rejects.toThrow(
                "Email is associated with another account"
            );

            expect(User.create).not.toHaveBeenCalled();
        });
    });


    // ==================== EXISTING USER ====================

    describe("Existing User Login", () => {

        it("finds users by their Google identity", async () => {

            const user = createMockUser();

            vi.mocked(User.findOne)
                .mockResolvedValue(user as never);

            await findOrCreateGoogleUser(identity);

            expect(User.findOne).toHaveBeenCalledWith({
                googleId: identity.googleId
            });
        });

        it("returns the existing account", async () => {

            const user = createMockUser();

            vi.mocked(User.findOne)
                .mockResolvedValue(user as never);

            const result = await findOrCreateGoogleUser(identity);

            expect(result.user).toBe(user);
            expect(result.isNewUser).toBe(false);
        });

        it("does not create duplicate accounts", async () => {

            vi.mocked(User.findOne)
                .mockResolvedValue(createMockUser() as never);

            await findOrCreateGoogleUser(identity);

            expect(User.create).not.toHaveBeenCalled();
        });

        it("updates the last login timestamp", async () => {

            const user = createMockUser();

            user.lastLoginAt = new Date(0);

            vi.mocked(User.findOne)
                .mockResolvedValue(user as never);

            await findOrCreateGoogleUser(identity);

            expect(user.lastLoginAt.getTime())
                .toBeGreaterThan(0);

            expect(user.save).toHaveBeenCalledOnce();
        });

        it("preserves existing profile information", async () => {

            const user = createMockUser();

            user.name = "Custom Profile Name";

            vi.mocked(User.findOne)
                .mockResolvedValue(user as never);

            await findOrCreateGoogleUser(identity);

            expect(user.name).toBe("Custom Profile Name");
        });

        it("rejects suspended accounts", async () => {

            vi.mocked(User.findOne)
                .mockResolvedValue(
                    createMockUser(UserStatus.SUSPENDED) as never
                );

            await expect(
                findOrCreateGoogleUser(identity)
            ).rejects.toThrow("Account is not active");
        });

        it("rejects accounts pending deletion", async () => {

            vi.mocked(User.findOne)
                .mockResolvedValue(
                    createMockUser(
                        UserStatus.PENDING_DELETION
                    ) as never
                );

            await expect(
                findOrCreateGoogleUser(identity)
            ).rejects.toThrow("Account is not active");
        });
    });


    // ==================== CONCURRENT REGISTRATION ====================

    describe("Concurrent Registration", () => {

        it("handles concurrent registration of the same identity", async () => {

            const user = createMockUser();

            vi.mocked(User.findOne)
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(user as never);

            vi.mocked(User.create)
                .mockRejectedValueOnce({
                    code: 11000
                });

            const result = await findOrCreateGoogleUser(identity);

            expect(result.user).toBe(user);
            expect(result.isNewUser).toBe(false);
            expect(user.save).toHaveBeenCalledOnce();
        });

        it("rejects conflicting Google identities", async () => {

            vi.mocked(User.create)
                .mockRejectedValueOnce({
                    code: 11000
                });

            await expect(
                findOrCreateGoogleUser(identity)
            ).rejects.toThrow("Account identity conflict");
        });

        it("rejects inactive accounts during concurrent registration", async () => {

            vi.mocked(User.findOne)
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(
                    createMockUser(UserStatus.SUSPENDED) as never
                );

            vi.mocked(User.create)
                .mockRejectedValueOnce({
                    code: 11000
                });

            await expect(
                findOrCreateGoogleUser(identity)
            ).rejects.toThrow("Account is not active");
        });

        it("propagates unexpected database errors", async () => {

            vi.mocked(User.create)
                .mockRejectedValueOnce(
                    new Error("Database unavailable")
                );

            await expect(
                findOrCreateGoogleUser(identity)
            ).rejects.toThrow("Database unavailable");
        });
    });
});