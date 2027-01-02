import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import OAuthTransaction from "../../models/oauthTransaction.model.ts";

import {
    createOAuthTransaction,
    consumeOAuthTransaction
} from "../../services/oauthTransaction.service.ts";

import {
    hashToken,
    generateCodeChallenge
} from "../../utils/oauthSecurity.ts";

import {
    OAUTH_TRANSACTION_DURATION
} from "../../config/googleOAuth.ts";

vi.mock("../../models/oauthTransaction.model.ts", () => ({
    default: {
        create: vi.fn(),
        findOneAndDelete: vi.fn()
    }
}));

const state = "a".repeat(43);
const browserBinding = "b".repeat(43);
const nonce = "c".repeat(43);
const codeVerifier = "d".repeat(43);

beforeEach(() => {
    vi.resetAllMocks();
});

describe("OAuth Transaction Service", () => {

    // ==================== CREATE TRANSACTION ====================

    describe("createOAuthTransaction", () => {

        it("generates valid transaction tokens", async () => {

            const transaction = await createOAuthTransaction();

            expect(transaction.state)
                .toMatch(/^[A-Za-z0-9_-]{43}$/);

            expect(transaction.nonce)
                .toMatch(/^[A-Za-z0-9_-]{43}$/);

            expect(transaction.browserBinding)
                .toMatch(/^[A-Za-z0-9_-]{43}$/);

            expect(transaction.codeChallenge)
                .toMatch(/^[A-Za-z0-9_-]{43}$/);
        });

        it("stores hashed state and browser binding", async () => {

            const transaction = await createOAuthTransaction();

            expect(OAuthTransaction.create)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        stateHash: hashToken(transaction.state),
                        browserBindingHash: hashToken(
                            transaction.browserBinding
                        ),
                        nonce: transaction.nonce
                    })
                );
        });

        it("does not store raw state or browser binding", async () => {

            await createOAuthTransaction();

            const stored = vi.mocked(OAuthTransaction.create)
                .mock.calls[0]![0];

            expect(stored).not.toHaveProperty("state");
            expect(stored).not.toHaveProperty("browserBinding");
        });

        it("generates a matching PKCE challenge", async () => {

            const transaction = await createOAuthTransaction();

            expect(OAuthTransaction.create)
                .toHaveBeenCalledWith(
                    expect.objectContaining({
                        codeVerifier: expect.any(String)
                    })
                );

            const stored = vi.mocked(OAuthTransaction.create)
                .mock.calls[0]![0] as {
                    codeVerifier: string
                };

            expect(transaction.codeChallenge).toBe(
                generateCodeChallenge(stored.codeVerifier)
            );
        });

        it("does not expose the code verifier", async () => {

            const transaction = await createOAuthTransaction();

            expect(transaction)
                .not.toHaveProperty("codeVerifier");
        });

        it("sets the correct expiration time", async () => {

            const before = Date.now();

            const transaction = await createOAuthTransaction();

            const after = Date.now();

            expect(transaction.expiresAt.getTime())
                .toBeGreaterThanOrEqual(
                    before + OAUTH_TRANSACTION_DURATION
                );

            expect(transaction.expiresAt.getTime())
                .toBeLessThanOrEqual(
                    after + OAUTH_TRANSACTION_DURATION
                );
        });

        it("propagates database creation errors", async () => {

            vi.mocked(OAuthTransaction.create)
                .mockRejectedValueOnce(
                    new Error("Database unavailable")
                );

            await expect(createOAuthTransaction())
                .rejects.toThrow("Database unavailable");
        });
    });


    // ==================== CONSUME TRANSACTION ====================

    describe("consumeOAuthTransaction", () => {

        it("rejects invalid state tokens", async () => {

            const result = await consumeOAuthTransaction(
                "invalid",
                browserBinding
            );

            expect(result).toBeNull();

            expect(OAuthTransaction.findOneAndDelete)
                .not.toHaveBeenCalled();
        });

        it("rejects invalid browser binding tokens", async () => {

            const result = await consumeOAuthTransaction(
                state,
                "invalid"
            );

            expect(result).toBeNull();

            expect(OAuthTransaction.findOneAndDelete)
                .not.toHaveBeenCalled();
        });

        it("queries using hashes and expiration constraints", async () => {

            const select = vi.fn().mockResolvedValue(null);

            vi.mocked(OAuthTransaction.findOneAndDelete)
                .mockReturnValue({ select } as never);

            await consumeOAuthTransaction(
                state,
                browserBinding
            );

            expect(OAuthTransaction.findOneAndDelete)
                .toHaveBeenCalledWith({
                    stateHash: hashToken(state),
                    browserBindingHash: hashToken(browserBinding),
                    expiresAt: {
                        $gt: expect.any(Date)
                    }
                });

            expect(select)
                .toHaveBeenCalledWith("+codeVerifier");
        });

        it("returns nonce and verifier for a valid transaction", async () => {

            const select = vi.fn().mockResolvedValue({
                nonce,
                codeVerifier
            });

            vi.mocked(OAuthTransaction.findOneAndDelete)
                .mockReturnValue({ select } as never);

            const result = await consumeOAuthTransaction(
                state,
                browserBinding
            );

            expect(result).toEqual({
                nonce,
                codeVerifier
            });
        });

        it("rejects transactions that do not match", async () => {

            const select = vi.fn().mockResolvedValue(null);

            vi.mocked(OAuthTransaction.findOneAndDelete)
                .mockReturnValue({ select } as never);

            const result = await consumeOAuthTransaction(
                state,
                browserBinding
            );

            expect(result).toBeNull();
        });

        it("rejects a previously consumed transaction", async () => {

            const select = vi.fn()
                .mockResolvedValueOnce({
                    nonce,
                    codeVerifier
                })
                .mockResolvedValueOnce(null);

            vi.mocked(OAuthTransaction.findOneAndDelete)
                .mockReturnValue({ select } as never);

            const first = await consumeOAuthTransaction(
                state,
                browserBinding
            );

            const second = await consumeOAuthTransaction(
                state,
                browserBinding
            );

            expect(first).not.toBeNull();
            expect(second).toBeNull();
        });

        it("propagates database consumption errors", async () => {

            const select = vi.fn().mockRejectedValue(
                new Error("Database unavailable")
            );

            vi.mocked(OAuthTransaction.findOneAndDelete)
                .mockReturnValue({ select } as never);

            await expect(
                consumeOAuthTransaction(state, browserBinding)
            ).rejects.toThrow("Database unavailable");
        });
    });
});