import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import Model from "../../models/aiRecommendation.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { WorkoutStartMode, WorkoutStatus, WorkoutSetType, WorkoutLoadBasis, type IWorkoutSession } from "../../types/workoutSession.types.ts";
import { TrackingType, Equipment } from "../../types/exercise.types.ts";
import { CardioType, CardioIntensity } from "../../types/workoutPlan.types.ts";
import { requireAIConsent } from "../../services/ai/consent.service.ts";
import { AI_CONSENT_VERSION, AIConsentError } from "../../services/ai/consent.policy.ts";
import { captureRecommendationLink, getLinkedRecommendationOutcome } from "../../services/ai/recommendationOutcome.service.ts";
import { contextFingerprint, makeRevision } from "../../services/ai/recommendationHistory.policy.ts";
import { syntheticOwner as owner, syntheticTarget as target, syntheticPrepared, syntheticResult } from "../fixtures/aiRecommendation.fixture.ts";
import type { RecommendationDecisionEvent } from "../../types/aiRecommendation.types.ts";
vi.mock("../../services/ai/consent.service.ts");

const id = new Types.ObjectId(), sessionId = new Types.ObjectId(), exerciseId = new Types.ObjectId(), setId = new Types.ObjectId();
const now = new Date("2026-12-27T10:00:00Z"), earlier = new Date(now.getTime() - 1000), later = new Date(now.getTime() + 1000);
const consent = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const details: Partial<IWorkoutSession> = {
    startMode: WorkoutStartMode.SCHEDULED, workoutPlanId: new Types.ObjectId(target.programId),
    workoutDayId: new Types.ObjectId(target.dayId), planVersion: target.planVersion, scheduledDate: target.scheduledDate,
};
const key = { userId: new Types.ObjectId(owner), programId: details.workoutPlanId, dayId: details.workoutDayId, scheduledDate: target.scheduledDate };
const p = syntheticPrepared(), result = syntheticResult();
result.recommendation.cardio = [0, 1].map(cardioIndex => ({ cardioIndex, type: CardioType.TREADMILL, action: "no-target", reason: "No target.",
    evidenceRefs: [], limitations: [], safetyNotes: [], targets: { durationSeconds: null, distanceKm: null, speedKmh: null, paceSecondsPerKm: null, inclinePercent: null, resistance: null } }));
const revision = makeRevision(result, p, consent, contextFingerprint(p, consent), 1, 1, earlier);
function event(sequence: number, recordedAt: Date, action: RecommendationDecisionEvent["action"] = "accept"): RecommendationDecisionEvent {
    return { sequence, version: 1, target: { kind: "exercise", slotIndex: 0, optionIndex: 0 }, action, recordedAt };
}
const link = { historyId: id, version: 1, decisionSequence: 1 };
const head = () => ({ _id: id, currentVersion: 1, revisions: [revision], decisionSequence: 2, decisions: [event(1, earlier), event(2, later, "reject")] });
const session = () => ({
    _id: sessionId, userId: new Types.ObjectId(owner), ...details, aiRecommendationLink: link, __v: 5, status: WorkoutStatus.PARTIAL,
    exercises: [
        { exerciseId, plannedSlotIndex: 0, exerciseSlug: "bench", trackingType: TrackingType.WEIGHT_REPS, perSide: false, equipment: Equipment.BARBELL,
            equipmentContextId: "rack-1", skipped: false, notes: "private exercise notes", sets: [
                { setId, setNumber: 1, completed: true, weight: 40, reps: 10, loadBasis: WorkoutLoadBasis.TOTAL, loadUnit: "kg", notes: "private set notes", rpe: 7, rir: 3 },
                { setNumber: 2, completed: true, isWarmup: true, weight: 20, reps: 8 },
                { setNumber: 3, completed: false }, { setNumber: 4, completed: true, setType: WorkoutSetType.DROP, weight: 30, reps: 8 },
            ] },
        { exerciseId: new Types.ObjectId(), plannedSlotIndex: 1, exerciseSlug: "bench", trackingType: TrackingType.WEIGHT_REPS, perSide: false, skipped: false,
            sets: [{ setNumber: 1, completed: true, weight: 30, reps: 8, left: { reps: 8, weight: 30 } }] },
        { exerciseId: new Types.ObjectId(), exerciseSlug: "unplanned", trackingType: TrackingType.REPS, perSide: false, skipped: false, sets: [] },
    ],
    cardio: [{ type: CardioType.TREADMILL, intensity: CardioIntensity.MODERATE, durationMinutes: 5, distance: 0.5, notes: "private cardio notes" }],
});
function mockWorkout(value: unknown) {
    const lean = vi.fn().mockResolvedValue(value);
    const select = vi.fn().mockReturnValue({ lean });
    vi.spyOn(WorkoutSession, "findOne").mockReturnValue({ select } as never);
    return { lean, select };
}
beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.mocked(requireAIConsent).mockResolvedValue(consent);
    vi.spyOn(Model.collection, "findOne").mockImplementation(async () => head() as never);
});
describe("optional scheduled-start link", () => {
    it("captures only the version and complete decision prefix observed before start", async () => {
        expect(await captureRecommendationLink(owner, details, now)).toEqual(link);
        expect(Model.collection.findOne).toHaveBeenCalledWith(key, expect.objectContaining({ maxTimeMS: 1000, readPreference: "primary" }));
        expect(requireAIConsent).toHaveBeenCalledExactlyOnceWith(owner);
        expect(Model.collection.updateOne).not.toHaveProperty("mock"); // no outcome write
    });
    it("leaves manual/freestyle/legacy workouts untouched and doesn't query history", async () => {
        for (const d of [{ ...details, startMode: WorkoutStartMode.FREESTYLE }, { ...details, startMode: WorkoutStartMode.UNSCHEDULED },
            { ...details, workoutDayId: undefined }, { ...details, workoutPlanId: undefined }, { ...details, scheduledDate: "invalid" },
            { ...details, planVersion: undefined }])
            expect(await captureRecommendationLink(owner, d, now)).toBeUndefined();
        expect(await captureRecommendationLink("bad", details, now)).toBeUndefined();
        expect(Model.collection.findOne).not.toHaveBeenCalled();
    });
    it("does not impose AI consent/history failures on a manual start", async () => {
        const spy = vi.mocked(Model.collection.findOne);
        spy.mockResolvedValueOnce(null as never);
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
        spy.mockRejectedValueOnce(new Error("database unavailable"));
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
        vi.mocked(requireAIConsent).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
        vi.mocked(requireAIConsent).mockResolvedValueOnce({ ...consent, revision: 2 });
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
    });
    it("does not link a different plan version, a future generation or malformed event state", async () => {
        const spy = vi.mocked(Model.collection.findOne);
        spy.mockResolvedValueOnce({ ...head(), currentVersion: 2 } as never);
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
        spy.mockResolvedValueOnce({ ...head(), revisions: [{ ...revision, generatedAt: later }] } as never);
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
        expect(await captureRecommendationLink(owner, { ...details, planVersion: 99 }, now)).toBeUndefined();
        spy.mockResolvedValueOnce({ ...head(), decisionSequence: 3 } as never);
        expect(await captureRecommendationLink(owner, details, now)).toBeUndefined();
        spy.mockResolvedValueOnce({ ...head(), decisions: undefined, decisionSequence: undefined } as never);
        expect(await captureRecommendationLink(owner, details, now)).toEqual({ ...link, decisionSequence: 0 });
    });
});
describe("read-only recorded outcomes", () => {
    it("reads exact owner/session/occurrence/version, links exact slot+movement, distinguishes actual metrics and filters nonworking work", async () => {
        mockWorkout(session());
        const data = await getLinkedRecommendationOutcome(owner, String(sessionId));
        expect(WorkoutSession.findOne).toHaveBeenCalledWith({ userId: owner, _id: String(sessionId) });
        expect(Model.collection.findOne).toHaveBeenCalledWith({ ...key, _id: id, "revisions.version": 1 },
            expect.objectContaining({ projection: expect.objectContaining({ revisions: { $elemMatch: { version: 1 } } }) }));
        expect(data).toMatchObject({ historyId: String(id), version: 1, decisionSequence: 1, sessionRevision: 5,
            decisions: [{ action: "accept", selected: true }], status: WorkoutStatus.PARTIAL,
            exercises: [{ matchedOptionIndexes: [0], workingSets: [{ setId: String(setId), reps: 10, weight: 40, rpe: 7 }] },
                { matchedOptionIndexes: [], workingSets: [{ left: { reps: 8, weight: 30 } }] }],
            cardio: [{ matchedCardioIndexes: [0, 1], matchBasis: "modality-only", durationSeconds: 300 }],
        });
        expect(data?.exercises[0].workingSets).toHaveLength(1);
        expect(JSON.stringify(data)).not.toContain("private");
        expect(requireAIConsent).not.toHaveBeenCalled();
        const corrected = session(); corrected.__v = 6; corrected.exercises[0].sets[0].reps = 11;
        mockWorkout(corrected);
        expect(await getLinkedRecommendationOutcome(owner, String(sessionId))).toMatchObject({ sessionRevision: 6,
            exercises: [{ workingSets: [{ reps: 11 }] }, expect.anything()] });
    });
    it.each([WorkoutStatus.IN_PROGRESS, WorkoutStatus.CANCELLED, WorkoutStatus.SKIPPED])("does not call unfinished/cancelled/skipped work a performed outcome: %s", async status => {
        mockWorkout({ ...session(), status });
        expect(await getLinkedRecommendationOutcome(owner, String(sessionId))).toMatchObject({ status, exercises: [], cardio: [] });
    });
    it("returns no attribution for unlinked sessions and rejects inaccessible or corrupt linked histories", async () => {
        await expect(getLinkedRecommendationOutcome(owner, "invalid")).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        mockWorkout(null);
        await expect(getLinkedRecommendationOutcome(owner, String(sessionId))).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        mockWorkout({ ...session(), aiRecommendationLink: undefined });
        expect(await getLinkedRecommendationOutcome(owner, String(sessionId))).toBeNull();
        mockWorkout(session());
        vi.mocked(Model.collection.findOne).mockResolvedValueOnce(null as never);
        await expect(getLinkedRecommendationOutcome(owner, String(sessionId))).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        vi.mocked(Model.collection.findOne).mockResolvedValueOnce({ ...head(), decisionSequence: 0 } as never);
        await expect(getLinkedRecommendationOutcome(owner, String(sessionId))).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        vi.mocked(Model.collection.findOne).mockRejectedValueOnce(new Error("private database"));
        await expect(getLinkedRecommendationOutcome(owner, String(sessionId))).rejects.toMatchObject({ code: "DECISION_UNAVAILABLE", message: expect.not.stringContaining("private") });
    });
});
