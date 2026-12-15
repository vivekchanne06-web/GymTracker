import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";

import {
    generateSecureToken,
    generateOAuthState,
    generateOAuthNonce,
    generateCodeVerifier,
    generateCodeChallenge,
    secureCompare,
    hashToken
} from "../../utils/oauthSecurity.ts";

describe("OAuth Security Utilities", () => {

    describe("generateSecureToken", () => {

        it("generates a 43-character token", () => {
            expect(generateSecureToken()).toHaveLength(43);
        });

        it("generates a URL-safe token", () => {
            expect(generateSecureToken()).toMatch(
                /^[A-Za-z0-9_-]{43}$/
            );
        });

        it("generates unique tokens", () => {
            const tokens = Array.from(
                { length: 100 },
                () => generateSecureToken()
            );

            expect(new Set(tokens).size).toBe(100);
        });
    });

    describe("OAuth state", () => {

        it("generates a valid state token", () => {
            expect(generateOAuthState()).toMatch(
                /^[A-Za-z0-9_-]{43}$/
            );
        });

        it("generates different state tokens", () => {
            expect(generateOAuthState()).not.toBe(
                generateOAuthState()
            );
        });
    });

    describe("OAuth nonce", () => {

        it("generates a valid nonce", () => {
            expect(generateOAuthNonce()).toMatch(
                /^[A-Za-z0-9_-]{43}$/
            );
        });

        it("generates different nonces", () => {
            expect(generateOAuthNonce()).not.toBe(
                generateOAuthNonce()
            );
        });
    });

    describe("PKCE", () => {

        it("generates a valid code verifier", () => {
            expect(generateCodeVerifier()).toMatch(
                /^[A-Za-z0-9_-]{43}$/
            );
        });

        it("generates a SHA-256 code challenge", () => {

            const verifier = generateCodeVerifier();

            const expected = createHash("sha256")
                .update(verifier)
                .digest("base64url");

            expect(generateCodeChallenge(verifier))
                .toBe(expected);
        });

        it("produces consistent challenges", () => {

            const verifier = generateCodeVerifier();

            expect(generateCodeChallenge(verifier))
                .toBe(generateCodeChallenge(verifier));
        });

        it("matches the RFC 7636 PKCE test vector", () => {

            const verifier =
                "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

            const expected =
                "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

            expect(generateCodeChallenge(verifier))
                .toBe(expected);
        });
    });

    describe("secureCompare", () => {

        it("accepts identical values", () => {
            expect(secureCompare("abc", "abc")).toBe(true);
        });

        it("rejects different values", () => {
            expect(secureCompare("abc", "xyz")).toBe(false);
        });

        it("rejects different lengths", () => {
            expect(secureCompare("abc", "abcd")).toBe(false);
        });

        it("rejects an empty value against a token", () => {
            expect(secureCompare("", "abc")).toBe(false);
        });
    });

    describe("hashToken", () => {

        it("generates a valid SHA-256 hash", () => {
            expect(hashToken("test-token")).toMatch(
                /^[a-f0-9]{64}$/
            );
        });

        it("produces consistent hashes", () => {
            expect(hashToken("test-token"))
                .toBe(hashToken("test-token"));
        });

        it("produces different hashes for different tokens", () => {
            expect(hashToken("token-one"))
                .not.toBe(hashToken("token-two"));
        });

        it("does not return the original token", () => {

            const token = generateSecureToken();

            expect(hashToken(token)).not.toBe(token);
        });
    });
});