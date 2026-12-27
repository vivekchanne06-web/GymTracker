import { describe, it, expect } from "vitest";
import { Types } from "mongoose";

import User from "../../models/user.model.ts";
import { AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import AuthSession from "../../models/authSession.model.ts";

import {
    UserRole,
    UserStatus
} from "../../types/user.types.ts";

describe("User Model", () => {

    const createUser = () => new User({
        googleId: "google-test-123",
        name: "Test User",
        email: "Test@Example.com",
        emailVerifiedAt: new Date()
    });

    it("should create a valid Google user", async () => {
        const user = createUser();

        await expect(user.validate()).resolves.toBeUndefined();
    });

    it("stores no implicit consent and validates the embedded non-public consent record", async () => {
        const user = createUser();
        expect(user.aiRecommendationConsent).toBeUndefined();
        expect(User.schema.path("aiRecommendationConsent").options.select).toBe(false);
        user.aiRecommendationConsent = {
            revision: 1, disclosureVersion: AI_CONSENT_VERSION, grantedAt: new Date(), revokedAt: null,
        };
        await expect(user.validate()).resolves.toBeUndefined();
        user.aiRecommendationConsent = { revision: 2, disclosureVersion: null, grantedAt: null, revokedAt: new Date() };
        await expect(user.validate()).resolves.toBeUndefined();
        user.aiRecommendationConsent = { revision: 0, disclosureVersion: AI_CONSENT_VERSION, grantedAt: new Date(), revokedAt: null };
        await expect(user.validate()).rejects.toThrow();
        user.aiRecommendationConsent = { revision: 1, disclosureVersion: null, grantedAt: null, revokedAt: null };
        await expect(user.validate()).rejects.toThrow();
    });

    it("should normalize email", async () => {
        const user = createUser();

        await user.validate();

        expect(user.normalizedEmail).toBe("test@example.com");
    });

    it("should assign default user role", () => {
        expect(createUser().role).toBe(UserRole.USER);
    });

    it("should assign active account status", () => {
        expect(createUser().status).toBe(UserStatus.ACTIVE);
    });

    it("should reject missing Google identity", async () => {
        const user = createUser();

        user.googleId = "";

        await expect(user.validate()).rejects.toThrow();
    });

    it("should reject invalid role", async () => {
        const user = createUser();

        user.set("role", "superadmin");

        await expect(user.validate()).rejects.toThrow();
    });

    it("should reject missing email verification", async () => {
        const user = createUser();

        user.set("emailVerifiedAt", undefined);

        await expect(user.validate()).rejects.toThrow();
    });
});

describe("Auth Session Model", () => {

    const createSession = () => new AuthSession({
        userId: new Types.ObjectId(),
        tokenHash: "a".repeat(64),
        expiresAt: new Date(Date.now() + 86400000)
    });

    it("should create a valid session", async () => {
        const session = createSession();

        await expect(session.validate()).resolves.toBeUndefined();
    });

    it("should reject invalid token hash", async () => {
        const session = createSession();

        session.tokenHash = "invalid-token";

        await expect(session.validate()).rejects.toThrow();
    });

    it("should require session ownership", async () => {
        const session = createSession();

        session.set("userId", undefined);

        await expect(session.validate()).rejects.toThrow();
    });

    it("should require expiration date", async () => {
        const session = createSession();

        session.set("expiresAt", undefined);

        await expect(session.validate()).rejects.toThrow();
    });

    it("should initialize last activity", () => {
        expect(createSession().lastSeenAt).toBeInstanceOf(Date);
    });

    it("should hide token hash from default queries", () => {
        expect(
            AuthSession.schema.path("tokenHash").options.select
        ).toBe(false);
    });

    it("should define session expiration TTL index", () => {
        const indexes = AuthSession.schema.indexes();

        expect(indexes).toEqual(
            expect.arrayContaining([
                [
                    { expiresAt: 1 },
                    expect.objectContaining({
                        expireAfterSeconds: 0
                    })
                ]
            ])
        );
    });
});