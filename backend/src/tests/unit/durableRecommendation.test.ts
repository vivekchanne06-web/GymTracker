import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import { syntheticOwner as owner, syntheticPrepared, syntheticResult } from "../fixtures/aiRecommendation.fixture.ts";
import { AI_CONSENT_VERSION, AIConsentError } from "../../services/ai/consent.policy.ts";
import { requireAIConsent } from "../../services/ai/consent.service.ts";
import { prepareCheckedWorkoutContext, consumeCheckedWorkoutContext, checkedContextForInference, revalidateCheckedWorkoutContext } from "../../services/ai/safety.service.ts";
import { buildUpcomingWorkoutContext } from "../../services/ai/context.builder.ts";
import { generateValidatedWorkoutRecommendation } from "../../services/ai/recommendation.service.ts";
import { validateRecommendationSemantics } from "../../services/ai/recommendation.semantic.ts";
import { generateDurableWorkoutRecommendation } from "../../services/ai/durableRecommendation.service.ts";
import { contextFingerprint, makeRevision, type HistoryHead } from "../../services/ai/recommendationHistory.policy.ts";
import { readHead, insertClaim, replaceClaim, failClaim, publishRevision, removeEmptyClaim } from "../../services/ai/recommendationHistory.repository.ts";
import { AIProviderError } from "../../services/ai/provider.ts";

vi.mock("../../services/ai/consent.service.ts");
vi.mock("../../services/ai/safety.service.ts");
vi.mock("../../services/ai/context.builder.ts");
vi.mock("../../services/ai/recommendation.service.ts");
vi.mock("../../services/ai/recommendation.semantic.ts");
vi.mock("../../services/ai/recommendationHistory.repository.ts");

const consent = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const now = new Date("2026-12-27T10:00:00Z");
const prepared = syntheticPrepared();
const checkIn = { private: "transient-check-in" };
const result = syntheticResult();
const firstRevision = makeRevision(result, prepared, consent, contextFingerprint(prepared, consent), 1, 1, now);
const id = new Types.ObjectId();
const start = (attemptNumber: number, currentVersion: number, revisions: HistoryHead["revisions"] = []): HistoryHead => ({
    _id: id, currentVersion, attemptNumber, revisions, attempt: { id: "claim-" + attemptNumber, state: "running", startedAt: now,
        expiresAt: new Date(Date.now() + 600000) },
});
let head: HistoryHead | null;
beforeEach(() => {
    vi.resetAllMocks();
    head = null;
    vi.mocked(requireAIConsent).mockResolvedValue(consent);
    vi.mocked(prepareCheckedWorkoutContext).mockImplementation(async () => ({ prepared: syntheticPrepared(), consent }));
    vi.mocked(buildUpcomingWorkoutContext).mockImplementation(async () => syntheticPrepared());
    vi.mocked(consumeCheckedWorkoutContext).mockResolvedValue("{}");
    vi.mocked(checkedContextForInference).mockReturnValue("{}");
    vi.mocked(revalidateCheckedWorkoutContext).mockResolvedValue(undefined);
    vi.mocked(generateValidatedWorkoutRecommendation).mockResolvedValue(syntheticResult());
    vi.mocked(validateRecommendationSemantics).mockImplementation(value => value as typeof result.recommendation);
    vi.mocked(removeEmptyClaim).mockResolvedValue(undefined);
    vi.mocked(readHead).mockImplementation(async () => head);
    vi.mocked(insertClaim).mockImplementation(async () => {
        head = start(1, 0);
        return { historyId: id, id: "claim-1", currentVersion: 0, attemptNumber: 1 };
    });
    vi.mocked(replaceClaim).mockImplementation(async (_key, old) => {
        head = start(old.attemptNumber + 1, old.currentVersion, old.revisions);
        return { historyId: id, id: head.attempt.id, attemptNumber: head.attemptNumber, currentVersion: old.currentVersion };
    });
    vi.mocked(publishRevision).mockImplementation(async (_key, _claim, revision) => {
        head = { ...head!, currentVersion: revision.version, revisions: [revision], attempt: { ...head!.attempt, state: "succeeded" } };
    });
    vi.mocked(failClaim).mockImplementation(async () => {
        if (head?.attempt.state === "running") head = { ...head, attempt: { ...head.attempt, state: "failed" } };
    });
});
function current() {
    head = start(1, 1, [firstRevision]);
    head.attempt.state = "succeeded";
}
describe("durable generation orchestration", () => {
    it("creates a single fenced claim, checks the exact context, publishes only validated output and reuses without inference", async () => {
        const generated = await generateDurableWorkoutRecommendation(owner, checkIn);
        expect(generated).toMatchObject({ reused: false, currentVersion: 1, attemptNumber: 1 });
        expect(prepareCheckedWorkoutContext).toHaveBeenCalledWith(owner, checkIn);
        expect(insertClaim).toHaveBeenCalledTimes(1);
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
        expect(buildUpcomingWorkoutContext).toHaveBeenCalledWith(owner);
        expect(publishRevision).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(vi.mocked(publishRevision).mock.calls)).not.toContain("transient-check-in");
        expect(vi.mocked(insertClaim).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(generateValidatedWorkoutRecommendation).mock.invocationCallOrder[0]);
        expect(vi.mocked(buildUpcomingWorkoutContext).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(publishRevision).mock.invocationCallOrder[0]);
        const cached = await generateDurableWorkoutRecommendation(owner, checkIn);
        expect(cached).toMatchObject({ reused: true, currentVersion: 1, attemptNumber: 1, revision: generated.revision });
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
        expect(consumeCheckedWorkoutContext).toHaveBeenCalledTimes(1);
        expect(validateRecommendationSemantics).toHaveBeenCalledTimes(1);
        expect(buildUpcomingWorkoutContext).toHaveBeenCalledTimes(2);
    });

    it("only supersedes a current version with a fresh explicit attempt CAS", async () => {
        current();
        await expect(generateDurableWorkoutRecommendation(owner, checkIn, { expectedAttempt: 2 })).rejects.toMatchObject({ code: "STALE_GENERATION" });
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
        const next = await generateDurableWorkoutRecommendation(owner, checkIn, { expectedAttempt: 1 });
        expect(next).toMatchObject({ reused: false, currentVersion: 2, attemptNumber: 2 });
        expect(replaceClaim).toHaveBeenCalledTimes(1);
        expect(insertClaim).not.toHaveBeenCalled();
        await expect(generateDurableWorkoutRecommendation(owner, checkIn, { expectedAttempt: 1 })).rejects.toMatchObject({ code: "STALE_GENERATION" });
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
    });

    it("stops before storage/inference on invalid directives, failed current check-in or missing consent", async () => {
        await expect(generateDurableWorkoutRecommendation(owner, checkIn, { force: true })).rejects.toMatchObject({ code: "INVALID_GENERATION_REQUEST" });
        expect(prepareCheckedWorkoutContext).not.toHaveBeenCalled();
        vi.mocked(prepareCheckedWorkoutContext).mockRejectedValueOnce(new Error("check-in denied"));
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toThrow("check-in denied");
        vi.mocked(requireAIConsent).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect(readHead).not.toHaveBeenCalled();
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
    });

    it("does not call Groq when another server wins the first insert", async () => {
        vi.mocked(insertClaim).mockImplementationOnce(async () => { head = start(1, 0); return null; });
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "GENERATION_IN_PROGRESS" });
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
        expect(insertClaim).toHaveBeenCalledTimes(1);
    });
    it("reuses a completed identical winner after unique-index contention", async () => {
        vi.mocked(insertClaim).mockImplementationOnce(async () => { current(); return null; });
        expect(await generateDurableWorkoutRecommendation(owner, checkIn)).toMatchObject({ reused: true, currentVersion: 1 });
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
    });
    it("never attempts a second CAS when the claim disappeared before re-read", async () => {
        vi.mocked(insertClaim).mockResolvedValueOnce(null);
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "STALE_GENERATION" });
        expect(insertClaim).toHaveBeenCalledTimes(1);
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
    });
    it("does not infer from a stale cache when a new profile/source digest is seen", async () => {
        current();
        const changed = syntheticPrepared();
        changed.localOnly.evidence.ev1.revision = 7;
        vi.mocked(prepareCheckedWorkoutContext).mockResolvedValueOnce({ prepared: changed, consent });
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "REGENERATION_REQUIRED" });
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
    });
    it("rejects a source edit found on cache revalidation with no inference", async () => {
        current();
        const changed = syntheticPrepared();
        changed.localOnly.equipment.equipment1 = "changed";
        vi.mocked(buildUpcomingWorkoutContext).mockResolvedValueOnce(changed);
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "CONTEXT_CHANGED" });
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
        expect(publishRevision).not.toHaveBeenCalled();
    });
    it("never publishes when sources change during a new inference", async () => {
        const changed = syntheticPrepared();
        changed.localOnly.evidence.ev1.revision = 7;
        vi.mocked(buildUpcomingWorkoutContext).mockResolvedValueOnce(changed);
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "CONTEXT_CHANGED" });
        expect(publishRevision).not.toHaveBeenCalled();
        expect(failClaim).toHaveBeenCalledTimes(1);
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "REGENERATION_REQUIRED" });
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
    });
    it("preserves the prior result on provider failure and requires an explicit new attempt for regeneration", async () => {
        current();
        vi.mocked(generateValidatedWorkoutRecommendation).mockRejectedValueOnce(new AIProviderError("TIMEOUT"));
        await expect(generateDurableWorkoutRecommendation(owner, checkIn, { expectedAttempt: 1 })).rejects.toMatchObject({ code: "TIMEOUT" });
        expect(publishRevision).not.toHaveBeenCalled();
        expect(failClaim).toHaveBeenCalledTimes(1);
        expect(await generateDurableWorkoutRecommendation(owner, checkIn)).toMatchObject({ reused: true, currentVersion: 1, attemptNumber: 2 });
        await expect(generateDurableWorkoutRecommendation(owner, checkIn, { expectedAttempt: 1 })).rejects.toMatchObject({ code: "STALE_GENERATION" });
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
    });
    it("handles account deletion immediately after a first claim without making a provider request", async () => {
        vi.mocked(requireAIConsent).mockResolvedValueOnce(consent).mockRejectedValueOnce(new AIConsentError("ACCOUNT_UNAVAILABLE"));
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        expect(removeEmptyClaim).toHaveBeenCalledTimes(1);
        expect(failClaim).toHaveBeenCalledTimes(1);
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
        expect(publishRevision).not.toHaveBeenCalled();
    });
    it("does not return a saved revision if consent changes after publication", async () => {
        vi.mocked(publishRevision).mockImplementationOnce(async () => {
            vi.mocked(requireAIConsent).mockRejectedValue(new AIConsentError("CONSENT_REQUIRED"));
        });
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect(failClaim).toHaveBeenCalledTimes(1);
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
    });
    it("does not return a cached revision superseded before its final read", async () => {
        current();
        vi.mocked(readHead).mockImplementationOnce(async () => head).mockResolvedValueOnce({ ...head!, currentVersion: 2 });
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toMatchObject({ code: "STALE_GENERATION" });
        expect(generateValidatedWorkoutRecommendation).not.toHaveBeenCalled();
    });
    it("does not retry on an uncertain publication or cleanup error", async () => {
        vi.mocked(publishRevision).mockRejectedValueOnce(new Error("write uncertain"));
        vi.mocked(failClaim).mockRejectedValueOnce(new Error("cleanup uncertain"));
        await expect(generateDurableWorkoutRecommendation(owner, checkIn)).rejects.toThrow("write uncertain");
        expect(generateValidatedWorkoutRecommendation).toHaveBeenCalledTimes(1);
        expect(publishRevision).toHaveBeenCalledTimes(1);
        expect(failClaim).toHaveBeenCalledTimes(1);
    });
});
