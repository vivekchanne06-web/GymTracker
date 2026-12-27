import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import User from "../../models/user.model.ts";
import { UserStatus, type AIRecommendationConsent } from "../../types/user.types.ts";
import {
    AI_CONSENT_DISCLOSURE, AI_CONSENT_VERSION, AIConsentError, consentStatus,
    isStoredAIConsent, parseAIConsentGrant,
} from "../../services/ai/consent.policy.ts";
import { getAIConsent, grantAIConsent, revokeAIConsent, requireAIConsent } from "../../services/ai/consent.service.ts";
import { GROQ_MODEL } from "../../services/ai/groq.provider.ts";

vi.mock("../../models/user.model.ts", () => ({ default: { findOne: vi.fn(), findOneAndUpdate: vi.fn() } }));
const owner = "100000000000000000000001";
const other = "100000000000000000000002";
const date = new Date("2026-12-27T09:00:00Z");
const grant = (revision = 1, disclosureVersion = AI_CONSENT_VERSION): AIRecommendationConsent => ({
    revision, disclosureVersion, grantedAt: date, revokedAt: null,
});
const revoke = (revision = 2): AIRecommendationConsent => ({ ...grant(revision), revokedAt: date });
const request = (expectedRevision = 0, disclosureVersion = AI_CONSENT_VERSION) => ({ expectedRevision, disclosureVersion, accepted: true });
const active = { _id: owner, status: UserStatus.ACTIVE };

function chain(value: unknown, error?: Error) {
    const lean = error ? vi.fn().mockRejectedValue(error) : vi.fn().mockResolvedValue(value);
    const select = vi.fn().mockReturnValue({ lean });
    return { select, lean };
}
function read(value: unknown, error?: Error) {
    const q = chain(value, error);
    vi.mocked(User.findOne).mockReturnValueOnce(q as unknown as ReturnType<typeof User.findOne>);
    return q;
}
function update(value: unknown, error?: Error) {
    const q = chain(value, error);
    vi.mocked(User.findOneAndUpdate).mockReturnValueOnce(q as unknown as ReturnType<typeof User.findOneAndUpdate>);
    return q;
}
function nextWrite() {
    // Echo the actual $set payload, as a successful database write would.
    vi.mocked(User.findOneAndUpdate).mockImplementationOnce((_filter, change) => {
        const payload = change as { $set: { aiRecommendationConsent: AIRecommendationConsent } };
        return chain({ aiRecommendationConsent: payload.$set.aiRecommendationConsent }) as unknown as ReturnType<typeof User.findOneAndUpdate>;
    });
}

beforeEach(() => vi.resetAllMocks());

describe("versioned AI consent disclosure and validation", () => {
    it("discloses the exact provider/model, scope, retention uncertainty, and withdrawal consequences", () => {
        expect(AI_CONSENT_DISCLOSURE).toMatchObject({ version: AI_CONSENT_VERSION, provider: "Groq", model: GROQ_MODEL });
        expect(AI_CONSENT_DISCLOSURE.providerDataPolicyUrl).toBe("https://console.groq.com/docs/your-data");
        expect(AI_CONSENT_DISCLOSURE.withdrawal).toContain("Manual workout tracking remains available");
        expect(AI_CONSENT_DISCLOSURE.processing).toContain("does not promise zero retention");
        expect(AI_CONSENT_DISCLOSURE.dataExcluded).toEqual(expect.arrayContaining([expect.stringContaining("authentication tokens")]));
    });
    it.each([
        null, [], {}, "true", { ...request(), accepted: false }, { ...request(), accepted: "true" },
        { ...request(), expectedRevision: "0" }, { ...request(), expectedRevision: -1 }, { ...request(), expectedRevision: 1.5 },
        { ...request(), expectedRevision: Infinity }, { ...request(), disclosureVersion: "" }, { ...request(), disclosureVersion: 1 },
        { ...request(), disclosureVersion: "v".repeat(81) }, { ...request(), userId: other }, { ...request(), grantedAt: date },
        { disclosureVersion: AI_CONSENT_VERSION, accepted: true },
    ].map(value => [value]))("rejects implicit, malformed and spoofed grants (%#)", value => {
        expect(() => parseAIConsentGrant(value)).toThrow(expect.objectContaining({ code: "INVALID_INPUT" }));
    });
    it("fingerprints the exact disclosed terms, including the approved provider and model", () => {
        const { version, ...content } = AI_CONSENT_DISCLOSURE;
        const hash = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 24);
        expect(version).toBe("gymtracker-groq-workout-v1-" + hash);
    });
    it("requires the current disclosure version and accepts only explicit true", () => {
        expect(parseAIConsentGrant(request(2))).toEqual({ expectedRevision: 2 });
        expect(() => parseAIConsentGrant(request(0, "old-v1"))).toThrow(expect.objectContaining({ code: "VERSION_MISMATCH" }));
    });
    it.each([
        null, [], {}, { ...grant(), revision: 0 }, { ...grant(), revision: 1.1 }, { ...grant(), revision: "1" },
        { ...grant(), disclosureVersion: null }, { ...grant(), grantedAt: null }, { ...grant(), grantedAt: new Date("invalid") },
        { ...grant(), revokedAt: "2026-12-27" }, { ...grant(), disclosureVersion: "invalid version" },
        { revision: 1, disclosureVersion: null, grantedAt: null, revokedAt: null },
    ].map(value => [value]))("rejects malformed persisted records (%#)", value => {
        expect(isStoredAIConsent(value)).toBe(false);
    });
    it("distinguishes absent, granted, revoked and outdated consent", () => {
        expect(consentStatus()).toEqual({ enabled: false, status: "not-granted", revision: 0, acceptedVersion: null, grantedAt: null, revokedAt: null });
        expect(consentStatus(grant())).toMatchObject({ enabled: true, status: "granted" });
        expect(consentStatus(revoke())).toMatchObject({ enabled: false, status: "revoked" });
        expect(consentStatus(grant(1, "old-v1"))).toMatchObject({ enabled: false, status: "renewal-required" });
        expect(consentStatus({ revision: 1, disclosureVersion: null, grantedAt: null, revokedAt: date })).toMatchObject({ enabled: false, status: "revoked" });
        expect(() => consentStatus({ ...grant(), grantedAt: null })).toThrow(AIConsentError);
    });
});

describe("account-scoped consent lifecycle and gate", () => {
    it("defaults to disabled with a narrow authenticated account projection", async () => {
        const q = read({});
        const data = await getAIConsent(owner);
        expect(data.state).toMatchObject({ enabled: false, revision: 0 });
        expect(User.findOne).toHaveBeenCalledWith(active);
        expect(q.select).toHaveBeenCalledWith("aiRecommendationConsent");
        expect(User.findOneAndUpdate).not.toHaveBeenCalled();
    });
    it("grants only with a compare-and-set on the active owner and absent record, with server dates", async () => {
        read({}); nextWrite();
        const result = await grantAIConsent(owner, request());
        expect(result.state).toMatchObject({ enabled: true, revision: 1, acceptedVersion: AI_CONSENT_VERSION, grantedAt: expect.any(Date), revokedAt: null });
        expect(User.findOneAndUpdate).toHaveBeenCalledWith(
            { ...active, aiRecommendationConsent: { $exists: false } },
            { $set: { aiRecommendationConsent: { ...grant(), grantedAt: expect.any(Date) } } },
            { returnDocument: "after", runValidators: true },
        );
    });
    it("does not write a repeated current grant; a stale request cannot regrant", async () => {
        read({ aiRecommendationConsent: grant() });
        expect((await grantAIConsent(owner, request(1))).state.revision).toBe(1);
        read({ aiRecommendationConsent: revoke() });
        await expect(grantAIConsent(owner, request(1))).rejects.toMatchObject({ code: "STATE_CHANGED" });
        expect(User.findOneAndUpdate).not.toHaveBeenCalled();
    });
    it("rejects mismatched versions before querying or changing storage", async () => {
        await expect(grantAIConsent(owner, request(0, "old-v1"))).rejects.toMatchObject({ code: "VERSION_MISMATCH" });
        expect(User.findOne).not.toHaveBeenCalled();
    });
    it("does not silently retry a stale grant when the revision CAS loses", async () => {
        read({}); update(null);
        await expect(grantAIConsent(owner, request())).rejects.toMatchObject({ code: "STATE_CHANGED" });
        expect(User.findOneAndUpdate).toHaveBeenCalledTimes(1);
    });
    it("regrants only after accepting the current version and current revision", async () => {
        read({ aiRecommendationConsent: grant(4, "old-v1") }); nextWrite();
        expect((await grantAIConsent(owner, request(4))).state).toMatchObject({ revision: 5, enabled: true, acceptedVersion: AI_CONSENT_VERSION });
        expect(User.findOneAndUpdate).toHaveBeenCalledWith(
            { ...active, "aiRecommendationConsent.revision": 4 }, expect.anything(), expect.anything(),
        );
    });
    it("revokes and preserves grant version/time while changing the revision", async () => {
        read({ aiRecommendationConsent: grant() }); nextWrite();
        const result = await revokeAIConsent(owner);
        expect(result.state).toMatchObject({ enabled: false, acceptedVersion: AI_CONSENT_VERSION, revision: 2, grantedAt: date, revokedAt: expect.any(Date) });
    });
    it("writes a revocation tombstone before first grant and advances a repeated revoke", async () => {
        read({}); nextWrite();
        const first = await revokeAIConsent(owner);
        expect(first.state).toMatchObject({ status: "revoked", revision: 1, acceptedVersion: null, grantedAt: null });
        const r = { revision: 1, disclosureVersion: null, grantedAt: null, revokedAt: date };
        read({ aiRecommendationConsent: r }); nextWrite();
        expect((await revokeAIConsent(owner)).state).toMatchObject({ enabled: false, revision: 2 });
    });
    it("retries a losing revoke CAS using the latest revision but never reports a failed CAS as success", async () => {
        read({ aiRecommendationConsent: grant() }); update(null);
        read({ aiRecommendationConsent: grant(2) }); nextWrite();
        expect((await revokeAIConsent(owner)).state).toMatchObject({ revision: 3, enabled: false });
        for (let i = 0; i < 3; i++) { read({ aiRecommendationConsent: grant(i + 3) }); update(null); }
        await expect(revokeAIConsent(owner)).rejects.toMatchObject({ code: "STATE_CHANGED" });
    });
    it("gates before inference and rejects stale tickets after revoke/regrant or owner/version change", async () => {
        read({ aiRecommendationConsent: grant() });
        const snapshot = await requireAIConsent(owner);
        expect(snapshot).toEqual({ owner, disclosureVersion: AI_CONSENT_VERSION, revision: 1 });
        read({ aiRecommendationConsent: grant() });
        expect(await requireAIConsent(owner, snapshot)).toEqual(snapshot);
        read({ aiRecommendationConsent: revoke() });
        await expect(requireAIConsent(owner, snapshot)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        read({ aiRecommendationConsent: grant(3) });
        await expect(requireAIConsent(owner, snapshot)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        read({ aiRecommendationConsent: grant() });
        await expect(requireAIConsent(other, snapshot)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        read({ aiRecommendationConsent: grant() });
        await expect(requireAIConsent(owner, { ...snapshot, disclosureVersion: "old-v1" })).rejects.toMatchObject({ code: "STATE_CHANGED" });
    });
    it.each([{}, { aiRecommendationConsent: grant(1, "old-v1") }, { aiRecommendationConsent: revoke() }])("denies a missing, old or revoked grant (%#)", user => {
        read(user);
        return expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
    });
    it("fails closed for invalid/inactive owners, corrupt records and database exceptions", async () => {
        await expect(requireAIConsent("invalid")).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        expect(User.findOne).not.toHaveBeenCalled();
        read(null);
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        read({ aiRecommendationConsent: null });
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "UNAVAILABLE" });
        read(null, new Error("private connection detail"));
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "UNAVAILABLE", message: "AI consent is temporarily unavailable." });
        read({}); update(null, new Error("private connection detail"));
        await expect(grantAIConsent(owner, request())).rejects.toMatchObject({ code: "UNAVAILABLE" });
    });
    it("fails closed if a write returns malformed state or the revision would overflow", async () => {
        read({}); update({});
        await expect(grantAIConsent(owner, request())).rejects.toMatchObject({ code: "UNAVAILABLE" });
        read({}); update({ aiRecommendationConsent: grant(3) });
        await expect(grantAIConsent(owner, request())).rejects.toMatchObject({ code: "UNAVAILABLE" });
        read({ aiRecommendationConsent: revoke(Number.MAX_SAFE_INTEGER) });
        await expect(grantAIConsent(owner, request(Number.MAX_SAFE_INTEGER))).rejects.toMatchObject({ code: "UNAVAILABLE" });
    });
});
