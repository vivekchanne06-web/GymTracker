import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import Model, { AI_HISTORY_LIMITS, type AIRecommendationHistory } from "../../models/aiRecommendation.model.ts";
import User from "../../models/user.model.ts";
import { TrackingType, Equipment, ExerciseType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import { CardioType } from "../../types/workoutPlan.types.ts";
import type { RecommendationDecisionEvent, RecommendationDecisionTarget } from "../../types/aiRecommendation.types.ts";
import { syntheticOwner as owner, syntheticTarget as target, syntheticPrepared, syntheticResult, syntheticNoTarget } from "../fixtures/aiRecommendation.fixture.ts";
import { AI_CONSENT_VERSION, AIConsentError } from "../../services/ai/consent.policy.ts";
import { AISafetyError } from "../../services/ai/safety.policy.ts";
import { requireAIConsent } from "../../services/ai/consent.service.ts";
import { prepareCheckedWorkoutContext, consumeCheckedWorkoutContext, revalidateCheckedWorkoutContext, checkedContextForInference } from "../../services/ai/safety.service.ts";
import { resolveUpcomingAIWorkout } from "../../services/ai/workoutTarget.ts";
import { validateRecommendationSemantics } from "../../services/ai/recommendation.semantic.ts";
import { contextFingerprint, makeRevision } from "../../services/ai/recommendationHistory.policy.ts";
import { effectiveDecisions, parseDecision, parseManualTargets, recommendationRow } from "../../services/ai/recommendationDecision.policy.ts";
import { recordRecommendationDecision } from "../../services/ai/recommendationDecision.service.ts";

vi.mock("../../services/ai/consent.service.ts");
vi.mock("../../services/ai/safety.service.ts");
vi.mock("../../services/ai/workoutTarget.ts", async importOriginal => ({ ...await importOriginal<typeof import("../../services/ai/workoutTarget.ts")>(), resolveUpcomingAIWorkout: vi.fn() }));
vi.mock("../../services/ai/recommendation.semantic.ts");

const historyId = new Types.ObjectId();
const choice = { kind: "exercise", slotIndex: 0, optionIndex: 0 } as const;
const alt = { ...choice, optionIndex: 1 };
const cardio = { kind: "cardio", cardioIndex: 0 } as const;
const input = { version: 1, expectedSequence: 0, target: choice, action: "accept" };
const consent = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const checkIn = { transient: "private-current-checkin" };
const now = new Date();
const tracking = { trackingType: TrackingType.WEIGHT_REPS, equipment: Equipment.BARBELL, exerciseType: ExerciseType.COMPOUND, perSide: false };
const load = { value: 40, unit: "kg", basis: WorkoutLoadBasis.TOTAL, implementCount: null } as const;
function prepared() {
    const p = syntheticPrepared();
    p.providerContext.exercises = [{ ref: "exercise1", ...tracking }] as unknown as typeof p.providerContext.exercises;
    return p;
}
function revision(result = syntheticResult()) { return makeRevision(result, prepared(), consent, contextFingerprint(prepared(), consent), 1, 1, now); }
function history() {
    return { _id: historyId, userId: new Types.ObjectId(owner), programId: new Types.ObjectId(target.programId),
        dayId: new Types.ObjectId(target.dayId), scheduledDate: target.scheduledDate, currentVersion: 1, revisions: [revision()] };
}
const error = (code: string) => expect.objectContaining({ code });

describe("exercise-level user decision policy", () => {
    it.each([null, {}, [], { ...input, version: 0 }, { ...input, expectedSequence: -1 },
        { ...input, version: "1" }, { ...input, action: "apply" }, { ...input, target: { ...choice, exerciseRef: "foreign" } },
        { ...input, target: { ...choice, slotIndex: -1 } }, { ...input, manualTargets: { reps: 10 } },
        { ...input, action: "override" }, { ...input, action: "reject", confirmEquipment: true },
        { ...input, confirmEquipment: false }, { ...input, userId: owner },
    ])("rejects malformed or privileged decision input %#", value => {
        expect(() => parseDecision(value)).toThrow(error("INVALID_DECISION"));
    });
    it("accepts a strict per-option or cardio action, not arbitrary exercise IDs or model values", () => {
        expect(parseDecision(input)).toMatchObject(input);
        expect(parseDecision({ ...input, target: cardio, action: "reject" })).toMatchObject({ target: cardio, action: "reject" });
        expect(() => recommendationRow(syntheticNoTarget(), alt)).toThrow(error("DECISION_NOT_FOUND"));
        expect(recommendationRow(syntheticNoTarget(), choice)).toMatchObject({ exerciseRef: "exercise1" });
    });
    it("keeps overrides as user-defined exact values and reuses tracking-mode compatibility", () => {
        expect(parseManualTargets({ load, reps: 10, sets: 3, restSeconds: 90 }, tracking)).toEqual({ load, reps: 10, sets: 3, restSeconds: 90 });
        expect(parseManualTargets({ durationSeconds: 300, distanceKm: 0.5, inclinePercent: 2 }, null)).toEqual({ durationSeconds: 300, distanceKm: 0.5, inclinePercent: 2 });
        expect(parseManualTargets({ sets: 2 }, tracking)).toEqual({ sets: 2 });
        expect(parseManualTargets({ durationSeconds: 20 }, { ...tracking, trackingType: TrackingType.DURATION })).toEqual({ durationSeconds: 20 });
        expect(parseManualTargets({ load: { value: 10, unit: "kg", basis: WorkoutLoadBasis.DUMBBELL, implementCount: 2 } },
            { ...tracking, equipment: Equipment.DUMBBELL })).toMatchObject({ load: { implementCount: 2 } });
    });
    it.each([null, {}, [], { reps: 0 }, { reps: 1.5 }, { reps: "12" }, { sets: 31 }, { restSeconds: 3601 },
        { load: { ...load, value: -1 } }, { load: { ...load, unit: "stone" } }, { load: { ...load, basis: "unknown" } },
        { load: { ...load, implementCount: 1 } }, { load: { ...load, basis: WorkoutLoadBasis.DUMBBELL, implementCount: 2 } },
        { load: { ...load, basis: WorkoutLoadBasis.ADDED, unit: "lb" } }, { load: { ...load, basis: WorkoutLoadBasis.ASSISTANCE } },
        { durationSeconds: 10 }, { assistanceLevel: 1 }, { resistance: 5 }, { weight: 10 }, { notes: "untrusted" },
        { reps: Infinity }, { reps: null }, { distanceKm: 1 }])("rejects invalid/incompatible manual targets %#", value => {
        expect(() => parseManualTargets(value, tracking)).toThrow(error("INVALID_DECISION"));
    });
    it("rejects strength-only cardio fields and conflicting assistance", () => {
        for (const v of [{ load }, { reps: 4 }, { sets: 2 }, { restSeconds: 20 }, { assistanceLevel: 2 }])
            expect(() => parseManualTargets(v, null)).toThrow(error("INVALID_DECISION"));
        expect(() => parseManualTargets({ load: { ...load, basis: WorkoutLoadBasis.ASSISTANCE }, assistanceLevel: 2 },
            { ...tracking, trackingType: TrackingType.REPS, equipment: Equipment.BODYWEIGHT, exerciseType: ExerciseType.CALISTHENICS })).toThrow(error("INVALID_DECISION"));
    });
    it("replays decisions with one active option per slot/cardio group, without reviving older selections or crossing versions", () => {
        const e = (sequence: number, target: RecommendationDecisionTarget, action: RecommendationDecisionEvent["action"], version = 1) =>
            ({ sequence, version, target, action, recordedAt: now });
        const events = [e(1, choice, "accept"), e(2, cardio, "accept"), e(3, alt, "override"), e(4, choice, "reject"),
            e(5, alt, "reject"), e(6, choice, "accept", 2)];
        expect(effectiveDecisions(events, 1, 3)).toMatchObject([
            { target: choice, action: "accept", selected: false },
            { target: cardio, selected: true },
            { target: alt, action: "override", selected: true },
        ]);
        expect(effectiveDecisions(events, 1, 5)).toMatchObject([
            { target: choice, action: "reject", selected: false },
            { target: cardio, selected: true },
            { target: alt, action: "reject", selected: false },
        ]);
        expect(effectiveDecisions(events, 2, 6)).toMatchObject([{ target: choice, selected: true }]);
    });
});

describe("owner-scoped atomic decision service", () => {
    let head: ReturnType<typeof history> & Partial<AIRecommendationHistory>;
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.resetAllMocks();
        head = history();
        vi.spyOn(User, "exists").mockReturnValue(Promise.resolve({ _id: owner }) as never);
        vi.spyOn(Model.collection, "findOne").mockImplementation(async () => head as never);
        vi.spyOn(Model.collection, "updateOne").mockResolvedValue({ modifiedCount: 1 } as never);
        vi.mocked(prepareCheckedWorkoutContext).mockImplementation(async () => ({ prepared: prepared(), consent }));
        vi.mocked(requireAIConsent).mockResolvedValue(consent);
        vi.mocked(consumeCheckedWorkoutContext).mockResolvedValue("{}");
        vi.mocked(revalidateCheckedWorkoutContext).mockResolvedValue(undefined);
        vi.mocked(checkedContextForInference).mockReturnValue("{}");
        vi.mocked(resolveUpcomingAIWorkout).mockResolvedValue({ target } as never);
        vi.mocked(validateRecommendationSemantics).mockImplementation(v => v as ReturnType<typeof syntheticNoTarget>);
    });
    it("appends a version-bound decision with owner/version/sequence CAS and no health answers or plan/actual write", async () => {
        const response = await recordRecommendationDecision(owner, String(historyId), input, checkIn);
        expect(response).toMatchObject({ decisionSequence: 1, version: 1, decision: { action: "accept", target: choice }, decisions: [{ selected: true }] });
        expect(Model.collection.findOne).toHaveBeenCalledWith({ _id: historyId, userId: new Types.ObjectId(owner) }, expect.anything());
        expect(Model.collection.updateOne).toHaveBeenCalledWith({
            _id: historyId, userId: new Types.ObjectId(owner), currentVersion: 1,
            $or: [{ decisionSequence: 0 }, { decisionSequence: { $exists: false } }],
        }, expect.objectContaining({ $inc: { decisionSequence: 1 }, $push: { decisions: expect.objectContaining({ version: 1, sequence: 1, action: "accept" }) } }),
        { writeConcern: { w: "majority" } });
        expect(JSON.stringify(vi.mocked(Model.collection.updateOne).mock.calls)).not.toContain("private-current-checkin");
        expect(consumeCheckedWorkoutContext).toHaveBeenCalledTimes(1);
        expect(prepareCheckedWorkoutContext).toHaveBeenCalledWith(owner, checkIn);
    });
    it("does not require consent or symptom clearance to reject; a stale target can't be rejected retroactively", async () => {
        vi.mocked(requireAIConsent).mockRejectedValue(new AIConsentError("CONSENT_REQUIRED"));
        const result = await recordRecommendationDecision(owner, String(historyId), { ...input, action: "reject" });
        expect(result.decision).toMatchObject({ action: "reject" });
        expect(prepareCheckedWorkoutContext).not.toHaveBeenCalled();
        expect(requireAIConsent).not.toHaveBeenCalled();
        vi.mocked(resolveUpcomingAIWorkout).mockResolvedValueOnce({ target: { ...target, planVersion: 2 } } as never);
        await expect(recordRecommendationDecision(owner, String(historyId), { ...input, action: "reject" })).rejects.toMatchObject({ code: "DECISION_CONTEXT_CHANGED" });
    });
    it("records manual override only as owner-entered fields with no AI target copy", async () => {
        const response = await recordRecommendationDecision(owner, String(historyId), { ...input, action: "override", manualTargets: { load, reps: 9 } }, checkIn);
        expect(response.decision).toMatchObject({ action: "override", manualTargets: { load, reps: 9 } });
        expect(response.decision.manualTargets).not.toHaveProperty("sets");
    });
    it("requires equipment confirmation for an actual numerical AI suggestion", async () => {
        const result = syntheticResult();
        result.recommendation.exercises[0].targets.load = { min: 40, max: 40, unit: "kg", basis: WorkoutLoadBasis.TOTAL, implementCount: null };
        head.revisions = [revision(result)];
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "EQUIPMENT_CONFIRMATION_REQUIRED" });
        expect(Model.collection.updateOne).not.toHaveBeenCalled();
        expect((await recordRecommendationDecision(owner, String(historyId), { ...input, confirmEquipment: true }, checkIn)).decision)
            .toMatchObject({ equipmentConfirmed: true });
    });
    it("rejects changed versions, stale sequences, corrupted history, missing target, absent owner and losing CAS", async () => {
        await expect(recordRecommendationDecision(owner, "foreign", input)).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        vi.mocked(User.exists).mockReturnValueOnce(Promise.resolve(null) as never);
        await expect(recordRecommendationDecision(owner, String(historyId), input)).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        vi.mocked(Model.collection.findOne).mockResolvedValueOnce(null as never);
        await expect(recordRecommendationDecision(owner, String(historyId), input)).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        await expect(recordRecommendationDecision(owner, String(historyId), { ...input, version: 2 })).rejects.toMatchObject({ code: "DECISION_CONFLICT" });
        await expect(recordRecommendationDecision(owner, String(historyId), { ...input, expectedSequence: 1 })).rejects.toMatchObject({ code: "DECISION_CONFLICT" });
        await expect(recordRecommendationDecision(owner, String(historyId), { ...input, target: alt })).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        vi.mocked(Model.collection.findOne).mockResolvedValueOnce({ ...head, decisionSequence: 1 } as never);
        await expect(recordRecommendationDecision(owner, String(historyId), input)).rejects.toMatchObject({ code: "DECISION_UNAVAILABLE" });
        vi.mocked(Model.collection.updateOne).mockResolvedValueOnce({ modifiedCount: 0 } as never);
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "DECISION_CONFLICT" });
    });
    it("blocks unsafe/expired check-in, changed consent/context before append and redacts database errors", async () => {
        vi.mocked(prepareCheckedWorkoutContext).mockRejectedValueOnce(new AISafetyError("CHECK_IN_CONCERN"));
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "CHECK_IN_CONCERN" });
        vi.mocked(prepareCheckedWorkoutContext).mockResolvedValueOnce({ prepared: prepared(), consent: { ...consent, revision: 2 } });
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "DECISION_CONTEXT_CHANGED" });
        const changed = prepared(); changed.localOnly.evidence.ev1.revision = 9;
        vi.mocked(prepareCheckedWorkoutContext).mockResolvedValueOnce({ prepared: changed, consent });
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "DECISION_CONTEXT_CHANGED" });
        vi.mocked(requireAIConsent).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect(Model.collection.updateOne).not.toHaveBeenCalled();
        vi.mocked(Model.collection.updateOne).mockRejectedValueOnce(new Error("private database detail"));
        await expect(recordRecommendationDecision(owner, String(historyId), input, checkIn)).rejects.toMatchObject({ code: "DECISION_UNAVAILABLE", message: expect.not.stringContaining("private") });
    });
    it("never overwrites decision history at the cap", async () => {
        head.decisionSequence = AI_HISTORY_LIMITS.decisionEventsPerOccurrence;
        head.decisions = Array(head.decisionSequence).fill({ sequence: 1 });
        await expect(recordRecommendationDecision(owner, String(historyId), { ...input, expectedSequence: head.decisionSequence }, checkIn)).rejects.toMatchObject({ code: "DECISION_LIMIT" });
        expect(Model.collection.updateOne).not.toHaveBeenCalled();
    });
    it("appends with a matching nonzero sequence and keeps earlier decisions", async () => {
        const prior = { sequence: 1, version: 1, target: choice, action: "accept", recordedAt: now } as const;
        head.decisionSequence = 1; head.decisions = [prior];
        const next = await recordRecommendationDecision(owner, String(historyId), { ...input, expectedSequence: 1, action: "reject" });
        expect(next).toMatchObject({ decisionSequence: 2, decisions: [{ action: "reject", selected: false }] });
        expect(Model.collection.updateOne).toHaveBeenCalledWith(expect.objectContaining({ decisionSequence: 1 }), expect.anything(), expect.anything());
    });
});
