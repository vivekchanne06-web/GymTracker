import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import {
    generateGoogleAuthUrl,
    verifyGoogleIdentity
} from "../../services/googleOAuth.service.ts";

const mocks = vi.hoisted(() => ({
    generateAuthUrl: vi.fn(),
    getToken: vi.fn(),
    verifyIdToken: vi.fn()
}));

vi.mock("../../config/googleOAuth.ts", () => ({
    createGoogleOAuthClient: () => mocks,

    getGoogleOAuthConfig: () => ({
        clientId: "test-client-id",
        callbackUrl:
            "http://localhost:3000/api/v1/auth/google/callback"
    }),

    GOOGLE_OAUTH_SCOPES: [
        "openid",
        "email",
        "profile"
    ]
}));

const state = "a".repeat(43);
const nonce = "b".repeat(43);
const codeVerifier = "c".repeat(43);
const codeChallenge = "d".repeat(43);

const validPayload = {
    sub: "google-user-123",
    name: "Test User",
    email: "test@example.com",
    email_verified: true,
    picture: "https://example.com/avatar.png",
    nonce
};

const mockPayload = (payload: unknown) => {

    mocks.verifyIdToken.mockResolvedValue({
        getPayload: () => payload
    });
};

beforeEach(() => {

    vi.resetAllMocks();

    mocks.generateAuthUrl.mockReturnValue(
        "https://accounts.google.com/test"
    );

    mocks.getToken.mockResolvedValue({
        tokens: {
            id_token: "test-id-token",
            access_token: "test-access-token"
        }
    });

    mockPayload(validPayload);
});

describe("Google OAuth Service", () => {

    // ==================== AUTHORIZATION URL ====================

    describe("generateGoogleAuthUrl", () => {

        it("returns the Google authorization URL", () => {

            const url = generateGoogleAuthUrl(
                state,
                nonce,
                codeChallenge
            );

            expect(url).toBe(
                "https://accounts.google.com/test"
            );
        });

        it("includes the required OAuth scopes", () => {

            generateGoogleAuthUrl(
                state,
                nonce,
                codeChallenge
            );

            expect(mocks.generateAuthUrl)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        scope: [
                            "openid",
                            "email",
                            "profile"
                        ]
                    })
                );
        });

        it("includes state and nonce", () => {

            generateGoogleAuthUrl(
                state,
                nonce,
                codeChallenge
            );

            expect(mocks.generateAuthUrl)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        state,
                        nonce
                    })
                );
        });

        it("uses SHA-256 PKCE", () => {

            generateGoogleAuthUrl(
                state,
                nonce,
                codeChallenge
            );

            expect(mocks.generateAuthUrl)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        code_challenge: codeChallenge,
                        code_challenge_method: "S256"
                    })
                );
        });

        it("does not request offline access", () => {

            generateGoogleAuthUrl(
                state,
                nonce,
                codeChallenge
            );

            expect(mocks.generateAuthUrl)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        access_type: "online"
                    })
                );
        });
    });


    // ==================== VERIFY IDENTITY ====================

    describe("verifyGoogleIdentity", () => {

        it("exchanges the authorization code using PKCE", async () => {

            await verifyGoogleIdentity(
                "authorization-code",
                codeVerifier,
                nonce
            );

            expect(mocks.getToken)
                .toHaveBeenCalledWith({
                    code: "authorization-code",
                    codeVerifier,
                    redirect_uri:
                        "http://localhost:3000/api/v1/auth/google/callback"
                });
        });

        it("verifies the ID token against the client ID", async () => {

            await verifyGoogleIdentity(
                "authorization-code",
                codeVerifier,
                nonce
            );

            expect(mocks.verifyIdToken)
                .toHaveBeenCalledWith({
                    idToken: "test-id-token",
                    audience: "test-client-id"
                });
        });

        it("returns verified identity information", async () => {

            const identity = await verifyGoogleIdentity(
                "authorization-code",
                codeVerifier,
                nonce
            );

            expect(identity).toEqual({
                googleId: "google-user-123",
                name: "Test User",
                email: "test@example.com",
                avatarUrl: "https://example.com/avatar.png"
            });
        });

        it("does not expose Google tokens", async () => {

            const identity = await verifyGoogleIdentity(
                "authorization-code",
                codeVerifier,
                nonce
            );

            expect(identity).not.toHaveProperty("access_token");
            expect(identity).not.toHaveProperty("refresh_token");
            expect(identity).not.toHaveProperty("id_token");
        });

        it("rejects missing ID tokens", async () => {

            mocks.getToken.mockResolvedValue({
                tokens: {}
            });

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow("Google identity token missing");
        });

        it("rejects missing identity payloads", async () => {

            mockPayload(undefined);

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow("Invalid Google identity");
        });

        it("rejects incorrect nonces", async () => {

            mockPayload({
                ...validPayload,
                nonce: "incorrect-nonce"
            });

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow("Invalid Google identity nonce");
        });

        it("rejects missing nonces", async () => {

            mockPayload({
                ...validPayload,
                nonce: undefined
            });

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow("Invalid Google identity nonce");
        });

        it("rejects unverified emails", async () => {

            mockPayload({
                ...validPayload,
                email_verified: false
            });

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow(
                "Google identity verification failed"
            );
        });

        it("rejects missing Google user IDs", async () => {

            mockPayload({
                ...validPayload,
                sub: undefined
            });

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow(
                "Google identity verification failed"
            );
        });

        it("rejects missing email addresses", async () => {

            mockPayload({
                ...validPayload,
                email: undefined
            });

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow(
                "Google identity verification failed"
            );
        });

        it("handles missing display names", async () => {

            mockPayload({
                ...validPayload,
                name: undefined
            });

            const identity = await verifyGoogleIdentity(
                "code",
                codeVerifier,
                nonce
            );

            expect(identity.name).toBe("GymTracker User");
        });

        it("handles missing profile pictures", async () => {

            mockPayload({
                ...validPayload,
                picture: undefined
            });

            const identity = await verifyGoogleIdentity(
                "code",
                codeVerifier,
                nonce
            );

            expect(identity).not.toHaveProperty("avatarUrl");
        });

        it("rejects failed Google token verification", async () => {

            mocks.verifyIdToken.mockRejectedValue(
                new Error("Invalid token signature")
            );

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow("Invalid token signature");
        });

        it("handles authorization code exchange failures", async () => {

            mocks.getToken.mockRejectedValue(
                new Error("Invalid authorization code")
            );

            await expect(
                verifyGoogleIdentity("code", codeVerifier, nonce)
            ).rejects.toThrow("Invalid authorization code");
        });
    });
});