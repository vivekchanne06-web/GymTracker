import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import "../setup.ts";
import { client, deviceCookie, signIn, userId } from "../fixtures/session.fixture.ts";
import { syntheticNoTarget, syntheticResult } from "../fixtures/aiRecommendation.fixture.ts";
import app from "../../app.ts";
import Exercise from "../../models/exercise.model.ts";
import Profile from "../../models/profile.model.ts";
import AIRecommendationHistory, { AI_HISTORY_LIMITS } from "../../models/aiRecommendation.model.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { WorkoutStartMode, WorkoutLoadBasis, WorkoutStatus } from "../../types/workoutSession.types.ts";
import { startWorkout, finishWorkout } from "../../services/workoutSession/session.service.ts";
import { replaceExercise } from "../../services/workoutSession/exercise.service.ts";
import { updateWorkoutSet } from "../../services/workoutSession/set.service.ts";
import { correctWorkoutRecord } from "../../services/workoutSession/correction.service.ts";
import { recordRecommendationDecision } from "../../services/ai/recommendationDecision.service.ts";
import { getLinkedRecommendationOutcome } from "../../services/ai/recommendationOutcome.service.ts";
import { WorkoutScheduleMode } from "../../types/workoutPlan.types.ts";
import { AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import { AI_CHECK_IN_VERSION, type AIReadinessCheckIn } from "../../services/ai/safety.policy.ts";
import { revokeAIConsent, grantAIConsent } from "../../services/ai/consent.service.ts";
import { getAICheckInForm } from "../../services/ai/safety.service.ts";
import { createGroqProvider } from "../../services/ai/groq.provider.ts";
import { generateDurableWorkoutRecommendation } from "../../services/ai/durableRecommendation.service.ts";
import { buildUpcomingWorkoutContext } from "../../services/ai/context.builder.ts";
import { occurrence } from "../../services/ai/recommendationHistory.policy.ts";
import { insertClaim, readHead, replaceClaim, failClaim, publishRevision } from "../../services/ai/recommendationHistory.repository.ts";

vi.mock("../../services/ai/groq.provider.ts", () => ({ createGroqProvider: vi.fn() }));
const owner = String(userId);
const grant = (expectedRevision = 0) => ({ accepted: true, disclosureVersion: AI_CONSENT_VERSION, expectedRevision });
const generate = vi.fn();
const query = () => AIRecommendationHistory.findOne({ userId }).select("+revisions +attempt").lean();

async function plan(alternatives = false) {
    const bench = exerciseSeed.find(e => e.slug === "barbell-bench-press")!;
    await Exercise.create(bench);
    const alternative = exerciseSeed.find(e => e.slug === "dumbbell-bench-press")!;
    if (alternatives) await Exercise.create(alternative);
    const program = await WorkoutProgram.create({
        userId, name: "Synthetic history program", isDraft: false,
        days: [{ name: "Synthetic day", muscleGroups: bench.primaryMuscles,
            exercises: [{ name: bench.name, sets: 3, options: [{ exerciseSlug: bench.slug, minReps: 8, maxReps: 12, restSeconds: 90, perSide: false },
                ...(alternatives ? [{ exerciseSlug: alternative.slug, minReps: 8, maxReps: 12, restSeconds: 90, perSide: false }] : [])] }],
        }],
        schedule: { mode: WorkoutScheduleMode.ROTATION, paused: false, weekdays: [], advanceOnSkip: false },
    });
    await Profile.create({ userId, activeWorkoutPlanId: program._id, preferences: { timezone: "UTC", restDays: [] } });
    await grantAIConsent(owner, grant());
    return program;
}
async function checkIn(): Promise<AIReadinessCheckIn> {
    const { target } = await getAICheckInForm(owner);
    return { version: AI_CHECK_IN_VERSION, target, fatigue: "moderate", recovery: "fair",
        symptoms: { chestPainOrPressure: "no", unusualBreathlessness: "no", dizzinessOrFaintness: "no", significantPainOrInjury: "no", otherConcerningSymptoms: "no" } };
}
function providerResult() {
    const result = syntheticResult();
    return { provider: result.provider, model: result.model, output: syntheticNoTarget(),
        latencyMs: result.latencyMs, usage: result.usage, requestBudget: result.requestBudget };
}
beforeEach(async () => {
    await AIRecommendationHistory.createIndexes();
    generate.mockReset().mockImplementation(async () => providerResult());
    vi.mocked(createGroqProvider).mockReturnValue({ generateStructured: generate });
});

describe("durable recommendations with real MongoDB and synthetic inference", () => {
    it("claims concurrent first generations exactly once, then reuses the exact context", async () => {
        await plan();
        const input = await checkIn();
        const both = await Promise.allSettled([
            generateDurableWorkoutRecommendation(owner, input), generateDurableWorkoutRecommendation(owner, input),
        ]);
        expect(both.some(r => r.status === "fulfilled")).toBe(true);
        for (const r of both) if (r.status === "rejected") expect(["GENERATION_IN_PROGRESS", "STALE_GENERATION"]).toContain(r.reason.code);
        expect(generate).toHaveBeenCalledTimes(1);
        expect(await AIRecommendationHistory.countDocuments({ userId })).toBe(1);
        const before = await query();
        expect(before).toMatchObject({ currentVersion: 1, attemptNumber: 1, revisions: [{ version: 1 }] });
        const cached = await generateDurableWorkoutRecommendation(owner, input);
        expect(cached).toMatchObject({ reused: true, currentVersion: 1, attemptNumber: 1 });
        expect(generate).toHaveBeenCalledTimes(1);
        expect(await query()).toEqual(before);
        expect(JSON.stringify(before)).not.toContain("significantPainOrInjury");
        expect(JSON.stringify(before)).not.toContain("providerContext");
    });

    it("appends immutable revisions and fences duplicate explicit regeneration and stale plan versions", async () => {
        const program = await plan();
        const first = await generateDurableWorkoutRecommendation(owner, await checkIn());
        const input = await checkIn();
        const both = await Promise.allSettled([
            generateDurableWorkoutRecommendation(owner, input, { expectedAttempt: 1 }),
            generateDurableWorkoutRecommendation(owner, input, { expectedAttempt: 1 }),
        ]);
        expect(both.filter(r => r.status === "fulfilled")).toHaveLength(1);
        expect(generate).toHaveBeenCalledTimes(2);
        await WorkoutProgram.updateOne({ _id: program._id, userId }, { $inc: { version: 1 } });
        const newInput = await checkIn();
        await expect(generateDurableWorkoutRecommendation(owner, newInput)).rejects.toMatchObject({ code: "REGENERATION_REQUIRED" });
        const third = await generateDurableWorkoutRecommendation(owner, newInput, { expectedAttempt: 2 });
        expect(third).toMatchObject({ currentVersion: 3, revision: { planVersion: program.version + 1 } });
        const history = await query();
        expect(history?.revisions.map(r => r.version)).toEqual([1, 2, 3]);
        expect(history?.revisions[0]).toEqual(first.revision);
        expect(await AIRecommendationHistory.countDocuments({ userId })).toBe(1);
        expect(generate).toHaveBeenCalledTimes(3);
    });

    it("retains the prior version when consent is withdrawn in-flight, requires explicit retry after regrant", async () => {
        await plan();
        const input = await checkIn();
        const first = await generateDurableWorkoutRecommendation(owner, input);
        generate.mockImplementationOnce(async () => { await revokeAIConsent(owner); return providerResult(); });
        await expect(generateDurableWorkoutRecommendation(owner, input, { expectedAttempt: 1 })).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect(await query()).toMatchObject({ currentVersion: 1, attemptNumber: 2, attempt: { state: "failed" }, revisions: [first.revision] });
        await grantAIConsent(owner, grant(2));
        await expect(generateDurableWorkoutRecommendation(owner, input)).rejects.toMatchObject({ code: "REGENERATION_REQUIRED" });
        await generateDurableWorkoutRecommendation(owner, input, { expectedAttempt: 2 });
        expect((await query())?.revisions.map(r => r.consent.revision)).toEqual([1, 3]);
        expect(generate).toHaveBeenCalledTimes(3);
    });

    it("fences an expired owner claim and a late publisher with atomic Mongo predicates", async () => {
        await plan();
        await generateDurableWorkoutRecommendation(owner, await checkIn());
        const key = occurrence(owner, (await checkIn()).target);
        const now = new Date();
        const firstHead = (await readHead(key))!;
        const old = (await replaceClaim(key, firstHead, now))!;
        expect(await replaceClaim(key, firstHead, now)).toBeNull();
        const running = (await readHead(key))!;
        expect(await replaceClaim(key, running, now)).toBeNull();
        const future = new Date(now.getTime() + AI_HISTORY_LIMITS.claimLeaseMs);
        const replacement = (await replaceClaim(key, running, future))!;
        const payload = { ...firstHead.revisions[0], version: 2, attemptNumber: old.attemptNumber };
        await expect(publishRevision(key, old, payload, future)).rejects.toMatchObject({ code: "STALE_GENERATION" });
        await failClaim(key, old, future);
        await publishRevision(key, replacement, { ...payload, attemptNumber: replacement.attemptNumber }, future);
        expect(await query()).toMatchObject({ currentVersion: 2, attemptNumber: replacement.attemptNumber, attempt: { state: "succeeded" } });
        expect(await insertClaim(key, future)).toBeNull();
    });

    it("discards a generated response when an owner profile edit changes the context during inference", async () => {
        await plan();
        const input = await checkIn();
        generate.mockImplementationOnce(async () => {
            await Profile.updateOne({ userId }, { $set: { trainingExperience: "intermediate" } });
            return providerResult();
        });
        await expect(generateDurableWorkoutRecommendation(owner, input)).rejects.toMatchObject({ code: "CONTEXT_CHANGED" });
        expect(await query()).toMatchObject({ currentVersion: 0, attemptNumber: 1, revisions: [], attempt: { state: "failed" } });
        expect((await client(app).get("/api/account/export/recommendations").expect(200)).body.data.entries).toEqual([]);
        await expect(generateDurableWorkoutRecommendation(owner, input)).rejects.toMatchObject({ code: "REGENERATION_REQUIRED" });
        expect(generate).toHaveBeenCalledTimes(1);
    });

    it("does not recreate an occurrence after confirmed account deletion during inference", async () => {
        await plan();
        const input = await checkIn();
        const a = client(app, await deviceCookie(userId));
        generate.mockImplementationOnce(async () => {
            await a.delete("/api/account").send({ confirmation: "DELETE" }).expect(200);
            return providerResult();
        });
        await expect(generateDurableWorkoutRecommendation(owner, input)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        expect(await AIRecommendationHistory.countDocuments({ userId })).toBe(0);
        expect(generate).toHaveBeenCalledTimes(1);
    });

    it("exports only owned durable history without claims, even after revocation, and deletes it with the account", async () => {
        await plan();
        await generateDurableWorkoutRecommendation(owner, await checkIn());
        const otherId = new Types.ObjectId();
        const other = client(app, await signIn(otherId));
        await revokeAIConsent(owner);
        const exported = await client(app).get("/api/account/export/recommendations").expect(200);
        expect(exported.body.data.entries).toHaveLength(1);
        expect(exported.body.data.entries[0]).toMatchObject({ currentVersion: 1, revisions: [{ version: 1 }] });
        expect(exported.body.data.entries[0]).not.toHaveProperty("attempt");
        expect(exported.body.data.entries[0]).not.toHaveProperty("attemptNumber");
        expect((await other.get("/api/account/export/recommendations").expect(200)).body.data.entries).toEqual([]);
        await client(app, await deviceCookie(userId)).delete("/api/account").send({ confirmation: "DELETE" }).expect(200);
        expect(await AIRecommendationHistory.countDocuments({ userId })).toBe(0);
    });
});

describe("recommendation API", () => {
    it("uses cookie auth, validates bodies, exposes only owner history and safely retries cached generations", async () => {
        await plan();
        const api = "/api/v1/ai";
        const a = client(app);
        const input = await checkIn();
        await request(app).post(api + "/recommendations").set("Origin", "http://localhost:5173").send({ checkIn: input }).expect(401);
        await a.post(api + "/recommendations").send({ checkIn: input, owner: "other" }).expect(400);
        expect(generate).not.toHaveBeenCalled();
        expect((await a.get(api + "/recommendations/current").expect(200)).body.data.history).toBeNull();
        const generated = await a.post(api + "/recommendations").send({ checkIn: input }).expect(201);
        const id = generated.body.data.historyId;
        expect(generated.body.data).toMatchObject({ reused: false, currentVersion: 1, revision: { version: 1 } });
        expect(generated.body.data.revision).not.toHaveProperty("contextFingerprint");
        expect((await a.post(api + "/recommendations").send({ checkIn: input }).expect(200)).body.data)
            .toMatchObject({ historyId: id, reused: true });
        expect(generate).toHaveBeenCalledTimes(1);
        const base = api + "/recommendations/" + id;
        expect((await a.get(api + "/recommendations?limit=1").expect(200)).body.data.entries).toMatchObject([{ historyId: id, currentVersion: 1 }]);
        expect((await a.get(api + "/recommendations/current").expect(200)).body.data.history).toMatchObject({ historyId: id, requiresFreshCheckIn: true });
        expect((await a.get(base + "?version=1").expect(200)).body.data.revision.version).toBe(1);
        await a.get(base + "?version=2").expect(404);
        const decision = { version: 1, expectedSequence: 0, target: { kind: "exercise", slotIndex: 0, optionIndex: 0 }, action: "accept" };
        await a.post(base + "/decisions").send({ decision, checkIn: input }).expect(201);
        await a.post(base + "/decisions").send({ decision, checkIn: input }).expect(409);
        expect((await a.get(base).expect(200)).body.data).toMatchObject({ decisionSequence: 1, decisions: [{ action: "accept" }] });
        const other = client(app, await signIn(new Types.ObjectId()));
        await other.get(base).expect(404);
        await other.post(base + "/decisions").send({ decision, checkIn: input }).expect(404);
        expect((await other.get(api + "/recommendations").expect(200)).body.data.entries).toEqual([]);
        await revokeAIConsent(owner);
        await a.get(base).expect(200);
        await a.post(api + "/recommendations").send({ checkIn: input }).expect(403);
        expect(generate).toHaveBeenCalledTimes(1);
    });
});

describe("exercise decisions and actual scheduled outcomes", () => {
    const target = (optionIndex = 0) => ({ kind: "exercise", slotIndex: 0, optionIndex });
    const decision = (expectedSequence: number, action: string, optionIndex = 0, version = 1) =>
        ({ version, expectedSequence, target: target(optionIndex), action });
    const ownedHistory = () => AIRecommendationHistory.findOne({ userId }).select("+revisions +decisions").lean();

    it("records atomic alternative choices and a manual override without changing the plan or auto-applying workout metrics", async () => {
        const program = await plan(true);
        generate.mockImplementation(async () => {
            const response = providerResult();
            response.output.exercises.push({ ...response.output.exercises[0], optionIndex: 1, exerciseRef: "exercise2" });
            return response;
        });
        const input = await checkIn();
        await generateDurableWorkoutRecommendation(owner, input);
        const id = String((await ownedHistory())!._id);
        await recordRecommendationDecision(owner, id, decision(0, "accept"), input);
        const manualTargets = { sets: 2, reps: 10, load: { value: 10, unit: "kg", basis: WorkoutLoadBasis.DUMBBELL, implementCount: 2 } };
        const modified = await recordRecommendationDecision(owner, id, { ...decision(1, "override", 1), manualTargets }, input);
        expect(modified.decisions).toMatchObject([{ selected: false }, { selected: true, action: "override", manualTargets }]);
        await expect(recordRecommendationDecision(owner, id, decision(1, "reject"))).rejects.toMatchObject({ code: "DECISION_CONFLICT" });
        expect(generate).toHaveBeenCalledTimes(1);
        const workout = await startWorkout(owner, { mode: WorkoutStartMode.SCHEDULED });
        const sessionId = String(workout._id);
        expect(workout.aiRecommendationLink).toMatchObject({ version: 1, decisionSequence: 2 });
        expect(workout.exercises[0].exerciseSlug).toBe("barbell-bench-press");
        expect(workout.exercises[0].sets).toHaveLength(3);
        expect(workout.exercises[0].sets[0]).not.toHaveProperty("weight");
        const replaced = await replaceExercise(owner, sessionId, "0", "dumbbell-bench-press");
        const recorded = await updateWorkoutSet(owner, sessionId, "0", "1",
            { weight: 12, reps: 8, loadUnit: "kg", loadBasis: WorkoutLoadBasis.DUMBBELL, implementCount: 2, completed: true }, replaced.__v);
        const finished = await finishWorkout(owner, sessionId, undefined, true, recorded.__v);
        const outcome = await getLinkedRecommendationOutcome(owner, sessionId);
        expect(outcome).toMatchObject({ status: WorkoutStatus.PARTIAL, decisionSequence: 2,
            decisions: [{ selected: false }, { selected: true, manualTargets }],
            exercises: [{ matchedOptionIndexes: [1], workingSets: [{ weight: 12, reps: 8 }] }] });
        await correctWorkoutRecord(owner, sessionId, finished.__v, "0", "1", { reps: 9 });
        expect(await getLinkedRecommendationOutcome(owner, sessionId)).toMatchObject({
            version: 1, decisionSequence: 2, exercises: [{ workingSets: [{ weight: 12, reps: 9 }] }] });
        expect((await WorkoutProgram.findById(program._id).lean())?.days[0].exercises[0].sets).toBe(3);
        expect((await ownedHistory())?.decisions).toHaveLength(2);
        const linked = await client(app).get("/api/v1/ai/outcomes/" + sessionId).expect(200);
        expect(linked.body.data.exercises[0].workingSets[0].reps).toBe(9);
        const other = client(app, await signIn(new Types.ObjectId()));
        await other.get("/api/v1/ai/outcomes/" + sessionId).expect(404);
        // A new scheduled occurrence can consider historical choices but only
        // actual working sets are evidence; old target refs and owner IDs stay local.
        const prepared = await buildUpcomingWorkoutContext(owner);
        const previous = prepared.providerContext.feedback.previousRecommendations;
        expect(previous).toHaveLength(1);
        expect(previous[0].rows).toEqual(expect.arrayContaining([
            expect.objectContaining({ exerciseRef: "exercise2", decision: expect.objectContaining({ action: "override", selected: true }),
                actual: expect.objectContaining({ firstRecordedReps: 9, workingSetCount: 1 }) }),
        ]));
        expect(JSON.stringify(previous)).not.toContain(sessionId);
        expect(JSON.stringify(previous)).not.toContain(id);
        expect(JSON.stringify(previous)).not.toContain("dumbbell-bench-press");
        expect((await ownedHistory())?.revisions[0].recommendation.exercises[1].targets.load).toBeNull();
        const exported = await client(app).get("/api/account/export/recommendations").expect(200);
        expect(exported.body.data.entries[0]).toMatchObject({ decisionSequence: 2, decisions: [{ action: "accept" }, { action: "override", manualTargets }] });
    });

    it("allows rejection after withdrawal, denies acceptance and cross-user access, and never duplicates a concurrent event", async () => {
        await plan();
        const input = await checkIn();
        await generateDurableWorkoutRecommendation(owner, input);
        const id = String((await ownedHistory())!._id);
        const both = await Promise.allSettled([
            recordRecommendationDecision(owner, id, decision(0, "accept"), input),
            recordRecommendationDecision(owner, id, decision(0, "accept"), input),
        ]);
        expect(both.filter(r => r.status === "fulfilled")).toHaveLength(1);
        expect((await ownedHistory())?.decisions).toHaveLength(1);
        const other = new Types.ObjectId();
        await signIn(other);
        await expect(recordRecommendationDecision(String(other), id, decision(1, "reject"))).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        await revokeAIConsent(owner);
        await expect(recordRecommendationDecision(owner, id, decision(1, "accept"), input)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect((await recordRecommendationDecision(owner, id, decision(1, "reject"))).decision.action).toBe("reject");
        const workout = await startWorkout(owner, { mode: WorkoutStartMode.SCHEDULED });
        expect(workout.aiRecommendationLink).toBeUndefined();
        expect(await getLinkedRecommendationOutcome(owner, String(workout._id))).toBeNull();
        await expect(getLinkedRecommendationOutcome(String(other), String(workout._id))).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
    });

    it("does not transfer earlier decisions to a regenerated version", async () => {
        await plan();
        const input = await checkIn();
        await generateDurableWorkoutRecommendation(owner, input);
        const id = String((await ownedHistory())!._id);
        await recordRecommendationDecision(owner, id, decision(0, "accept"), input);
        await generateDurableWorkoutRecommendation(owner, input, { expectedAttempt: 1 });
        await expect(recordRecommendationDecision(owner, id, decision(1, "reject"))).rejects.toMatchObject({ code: "DECISION_CONFLICT" });
        await recordRecommendationDecision(owner, id, decision(1, "reject", 0, 2));
        const history = await ownedHistory();
        expect(history?.decisions?.map(e => e.version)).toEqual([1, 2]);
        const workout = await startWorkout(owner, { mode: WorkoutStartMode.SCHEDULED });
        const outcome = await getLinkedRecommendationOutcome(owner, String(workout._id));
        expect(outcome).toMatchObject({ version: 2, decisionSequence: 2, decisions: [{ action: "reject", selected: false }] });
        expect(generate).toHaveBeenCalledTimes(2);
    });
});
