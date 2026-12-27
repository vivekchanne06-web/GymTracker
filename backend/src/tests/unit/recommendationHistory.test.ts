import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import Model, { AI_HISTORY_LIMITS } from "../../models/aiRecommendation.model.ts";
import { syntheticOwner as owner, syntheticTarget as target, syntheticPrepared, syntheticResult } from "../fixtures/aiRecommendation.fixture.ts";
import { AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import { chooseGeneration, contextFingerprint, makeRevision, occurrence, regenerationAttempt, type HistoryHead } from "../../services/ai/recommendationHistory.policy.ts";
import { insertClaim, readHead, replaceClaim, publishRevision, failClaim, removeEmptyClaim } from "../../services/ai/recommendationHistory.repository.ts";

const consent = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const now = new Date("2026-12-27T10:00:00Z");
const key = occurrence(owner, target);
const prepared = syntheticPrepared();
const digest = contextFingerprint(prepared, consent);
const revision = makeRevision(syntheticResult(), prepared, consent, digest, 1, 1, now);
const expiration = new Date(now.getTime() + AI_HISTORY_LIMITS.claimLeaseMs);

function head(state: HistoryHead["attempt"]["state"] = "succeeded", version = 1, attempt = 1): HistoryHead {
    return { _id: new Types.ObjectId(), currentVersion: version, attemptNumber: attempt,
        attempt: { id: "synthetic-claim", state, startedAt: now, expiresAt: expiration },
        revisions: version ? [{ ...revision, version }] : [] };
}
const error = (code: string) => expect.objectContaining({ code });
describe("occurrence and version/cache policy", () => {
    it("declares a unique occurrence index, immutable owner/plan/day/date, private claim/revision fields and export index", async () => {
        expect(Model.schema.indexes()).toContainEqual([
            { userId: 1, programId: 1, dayId: 1, scheduledDate: 1 },
            expect.objectContaining({ unique: true, name: "unique_ai_workout_occurrence" }),
        ]);
        expect(Model.schema.indexes()).toContainEqual([{ userId: 1, _id: 1 }, expect.objectContaining({ name: "owner_ai_history_export" })]);
        for (const path of ["userId", "programId", "dayId", "scheduledDate"]) expect(Model.schema.path(path).options.immutable).toBe(true);
        for (const path of ["attempt", "revisions"]) expect(Model.schema.path(path).options.select).toBe(false);
        const record = new Model({ ...key, currentVersion: 0, attemptNumber: 1,
            attempt: { id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", state: "running", startedAt: now, expiresAt: expiration } });
        await expect(record.validate()).resolves.toBeUndefined();
        record.revisions = Array(AI_HISTORY_LIMITS.revisionsPerOccurrence + 1).fill(revision);
        await expect(record.validate()).rejects.toMatchObject({ errors: { revisions: expect.anything() } });
    });

    it("does not fork the occurrence when the plan version changes, but changes the fingerprint", () => {
        const changed = syntheticPrepared({ ...target, planVersion: 1 });
        expect(occurrence(owner, changed.localOnly.target)).toEqual(key);
        expect(contextFingerprint(changed, consent)).not.toBe(digest);
        expect(contextFingerprint(syntheticPrepared(), consent)).toBe(digest);
        expect(contextFingerprint(prepared, { ...consent, revision: 2 })).not.toBe(digest);
        const source = syntheticPrepared();
        source.localOnly.evidence.ev1.revision = 2;
        expect(contextFingerprint(source, consent)).not.toBe(digest);
        const equipment = syntheticPrepared();
        equipment.localOnly.equipment.equipment1 = "different-rack";
        expect(contextFingerprint(equipment, consent)).not.toBe(digest);
        expect(occurrence("100000000000000000000002", target)).not.toEqual(key);
        expect(occurrence(owner, { ...target, scheduledDate: "2027-01-02" })).not.toEqual(key);
    });

    it.each([
        ["invalid-owner", target], [owner, { ...target, programId: "oops" }], [owner, { ...target, dayId: "oops" }],
        [owner, { ...target, scheduledDate: "2026-02-30" }], [owner, { ...target, planVersion: -1 }],
        [owner, { ...target, planVersion: 0.5 }],
    ] as const)("rejects malformed occurrence %#", (id, t) => {
        expect(() => occurrence(id, t)).toThrow(error("INVALID_GENERATION_REQUEST"));
    });

    it.each([null, true, "1", [], {}, { expectedAttempt: 0 }, { expectedAttempt: -1 },
        { expectedAttempt: "1" }, { expectedAttempt: 1.2 }, { expectedAttempt: 1, force: true },
    ])("rejects malformed or unversioned regeneration %#", input => {
        expect(() => regenerationAttempt(input)).toThrow(error("INVALID_GENERATION_REQUEST"));
    });

    it("only accepts explicit fresh attempt numbers, not a force flag", () => {
        expect(regenerationAttempt(undefined)).toBeNull();
        expect(regenerationAttempt({ expectedAttempt: 2 })).toBe(2);
        expect(chooseGeneration(null, digest, null, now)).toEqual({ kind: "first" });
        expect(() => chooseGeneration(null, digest, 1, now)).toThrow(error("STALE_GENERATION"));
        expect(chooseGeneration(head(), digest, null, now)).toMatchObject({ kind: "reuse", revision });
        expect(chooseGeneration(head(), digest, 1, now)).toEqual({ kind: "claim" });
        expect(() => chooseGeneration(head(), "changed", null, now)).toThrow(error("REGENERATION_REQUIRED"));
        expect(() => chooseGeneration(head(), digest, 2, now)).toThrow(error("STALE_GENERATION"));
    });

    it("blocks an unexpired claim, explicitly retries a fenced expired or failed claim, and preserves older usable output", () => {
        expect(() => chooseGeneration(head("running"), digest, null, now)).toThrow(error("GENERATION_IN_PROGRESS"));
        expect(() => chooseGeneration(head("running"), digest, 1, now)).toThrow(error("GENERATION_IN_PROGRESS"));
        expect(chooseGeneration(head("running"), digest, 1, expiration)).toEqual({ kind: "claim" });
        expect(() => chooseGeneration(head("running", 0), digest, null, expiration)).toThrow(error("REGENERATION_REQUIRED"));
        expect(chooseGeneration(head("failed"), digest, null, now)).toMatchObject({ kind: "reuse" });
        expect(() => chooseGeneration(head("failed", 0), digest, null, now)).toThrow(error("REGENERATION_REQUIRED"));
        expect(chooseGeneration(head("failed", 0), digest, 1, now)).toEqual({ kind: "claim" });
    });

    it("never evicts history at the bound or overflows the generation counter", () => {
        const full = head("succeeded", AI_HISTORY_LIMITS.revisionsPerOccurrence);
        expect(chooseGeneration(full, digest, null, now)).toMatchObject({ kind: "reuse" });
        expect(() => chooseGeneration(full, digest, 1, now)).toThrow(error("HISTORY_LIMIT"));
        expect(() => chooseGeneration(head("failed", 1, Number.MAX_SAFE_INTEGER), digest, Number.MAX_SAFE_INTEGER, now))
            .toThrow(error("HISTORY_LIMIT"));
    });

    it.each([
        { attemptNumber: 0 }, { currentVersion: -1 }, { currentVersion: 2 }, { currentVersion: 100 }, { revisions: [] },
        { revisions: null }, { revisions: [revision, revision] }, { attempt: null },
        { attempt: { id: "x", state: "bogus", expiresAt: expiration } },
        { attempt: { id: "x", state: "failed", expiresAt: "bad" } },
        { attempt: { id: "x", state: "failed", expiresAt: new Date(NaN) } },
    ])("rejects corrupt head %#", patch => {
        expect(() => chooseGeneration({ ...head(), ...patch } as HistoryHead, digest, null, now)).toThrow(error("HISTORY_UNAVAILABLE"));
    });
});

describe("durable revision data minimization", () => {
    it("retains validated structured values, only cited bindings and versions; never the raw input/output or health answers", () => {
        const result = syntheticResult();
        result.recommendation.exercises[0].evidenceRefs = ["ev1"];
        result.recommendation.exercises[0].targets.equipmentContextRef = "equipment1";
        result.recommendation.exercises[0].targets.bandRef = "band1";
        const saved = makeRevision({ ...result, rawOutput: "raw" } as typeof result, prepared, consent, digest, 2, 3, now);
        expect(saved).toMatchObject({ version: 2, attemptNumber: 3, contextFingerprint: digest, planVersion: 0,
            consent: { revision: 1, disclosureVersion: AI_CONSENT_VERSION }, recommendation: result.recommendation,
            bindings: { exercises: { exercise1: "bench" }, evidence: { ev1: prepared.localOnly.evidence.ev1 },
                equipment: { equipment1: "rack-1" }, bands: { band1: "synthetic-band" } },
        });
        expect(Object.keys(saved.bindings.evidence)).toEqual(["ev1"]);
        expect(Object.keys(saved.bindings.equipment)).toEqual(["equipment1"]);
        expect(JSON.stringify(saved)).not.toContain("input-not-to-be-stored");
        expect(saved).not.toHaveProperty("rawOutput");
        expect(saved.consent).not.toHaveProperty("owner");
    });
    it("refuses missing refs and oversize revisions without truncating", () => {
        const missing = syntheticResult();
        missing.recommendation.exercises[0].evidenceRefs = ["not-real"];
        expect(() => makeRevision(missing, prepared, consent, digest, 1, 1, now)).toThrow(error("HISTORY_UNAVAILABLE"));
        const large = syntheticResult();
        large.recommendation.exercises[0].reason = "a".repeat(AI_HISTORY_LIMITS.bytesPerRevision);
        expect(() => makeRevision(large, prepared, consent, digest, 1, 1, now)).toThrow(error("HISTORY_LIMIT"));
        const bad = syntheticResult();
        Object.assign(bad, { usage: { circular: bad } });
        expect(() => makeRevision(bad, prepared, consent, digest, 1, 1, now)).toThrow(error("HISTORY_UNAVAILABLE"));
    });
});

describe("Mongo claim and publication predicates", () => {
    beforeEach(() => vi.restoreAllMocks());
    it("projects only the last revision, reads primary and redacts database failures", async () => {
        const spy = vi.spyOn(Model.collection, "findOne").mockResolvedValue(head() as never);
        expect(await readHead(key)).toMatchObject({ currentVersion: 1 });
        expect(spy).toHaveBeenCalledWith(key, expect.objectContaining({ readPreference: "primary", projection: expect.objectContaining({ revisions: { $slice: -1 } }) }));
        spy.mockRejectedValueOnce(new Error("private database error"));
        await expect(readHead(key)).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE", message: expect.not.stringContaining("private") });
    });
    it("inserts one empty bounded occurrence with majority acknowledgement, handles a unique conflict and redacts other errors", async () => {
        const spy = vi.spyOn(Model.collection, "insertOne").mockResolvedValue({ acknowledged: true } as never);
        const claim = (await insertClaim(key, now))!;
        expect(spy).toHaveBeenCalledWith(expect.objectContaining({
            ...key, _id: claim.historyId, attemptNumber: 1, currentVersion: 0, revisions: [],
            attempt: { id: claim.id, state: "running", startedAt: now, expiresAt: expiration },
        }), { writeConcern: { w: "majority" } });
        spy.mockRejectedValueOnce({ code: 11000 });
        expect(await insertClaim(key, now)).toBeNull();
        spy.mockRejectedValueOnce(new Error("private"));
        await expect(insertClaim(key, now)).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE" });
    });
    it("uses CAS with scope, old claim, sequence, current version and expiry; appends and advances in one write", async () => {
        const spy = vi.spyOn(Model.collection, "updateOne").mockResolvedValue({ modifiedCount: 1 } as never);
        const prior = head();
        const claim = (await replaceClaim(key, prior, now))!;
        expect(spy).toHaveBeenCalledWith(expect.objectContaining({
            ...key, _id: prior._id, attemptNumber: 1, currentVersion: 1, "attempt.id": prior.attempt.id,
            "attempt.state": "succeeded", $or: expect.arrayContaining([{ "attempt.state": "running", "attempt.expiresAt": { $lte: now } }]),
        }), expect.objectContaining({ $inc: { attemptNumber: 1 } }), { writeConcern: { w: "majority" } });
        const next = { ...revision, version: 2, attemptNumber: 2 };
        await publishRevision(key, claim, next, now);
        expect(spy).toHaveBeenLastCalledWith({
            ...key, _id: claim.historyId, attemptNumber: 2, currentVersion: 1, "attempt.id": claim.id,
            "attempt.state": "running", "attempt.expiresAt": { $gt: now },
        }, { $push: { revisions: next }, $set: { currentVersion: 2, "attempt.state": "succeeded", updatedAt: now } },
        { writeConcern: { w: "majority" } });
        spy.mockResolvedValueOnce({ modifiedCount: 0 } as never);
        expect(await replaceClaim(key, prior, now)).toBeNull();
        spy.mockResolvedValueOnce({ modifiedCount: 0 } as never);
        await expect(publishRevision(key, claim, next, now)).rejects.toMatchObject({ code: "STALE_GENERATION" });
        await expect(publishRevision(key, claim, revision, now)).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE" });
        await expect(publishRevision(key, claim, { ...next, attemptNumber: 1 }, now)).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE" });
        spy.mockRejectedValueOnce(new Error("private"));
        await expect(publishRevision(key, claim, next, now)).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE" });
    });
    it("fails only the matching claim and removes an empty claim only when requested", async () => {
        const update = vi.spyOn(Model.collection, "updateOne").mockResolvedValue({ modifiedCount: 1 } as never);
        const remove = vi.spyOn(Model.collection, "deleteOne").mockResolvedValue({ deletedCount: 1 } as never);
        const claim = { id: "claim", currentVersion: 0, attemptNumber: 1, historyId: new Types.ObjectId() };
        await failClaim(key, claim, now);
        expect(update).toHaveBeenCalledWith({ ...key, _id: claim.historyId, attemptNumber: 1, currentVersion: 0,
            "attempt.id": "claim", "attempt.state": "running" }, { $set: { "attempt.state": "failed", updatedAt: now } }, { writeConcern: { w: "majority" } });
        await removeEmptyClaim(key, { ...claim, currentVersion: 1 });
        expect(remove).not.toHaveBeenCalled();
        await removeEmptyClaim(key, claim);
        expect(remove).toHaveBeenCalledWith({ ...key, _id: claim.historyId, currentVersion: 0, attemptNumber: 1,
            "attempt.id": claim.id }, { writeConcern: { w: "majority" } });
    });
});
