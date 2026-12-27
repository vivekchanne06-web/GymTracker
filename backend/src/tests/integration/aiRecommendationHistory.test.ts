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
import { WorkoutScheduleMode } from "../../types/workoutPlan.types.ts";
import { AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import { AI_CHECK_IN_VERSION, type AIReadinessCheckIn } from "../../services/ai/safety.policy.ts";
import { revokeAIConsent, grantAIConsent } from "../../services/ai/consent.service.ts";
import { getAICheckInForm } from "../../services/ai/safety.service.ts";
import { createGroqProvider } from "../../services/ai/groq.provider.ts";
import { generateDurableWorkoutRecommendation } from "../../services/ai/durableRecommendation.service.ts";
import { occurrence } from "../../services/ai/recommendationHistory.policy.ts";
import { insertClaim, readHead, replaceClaim, failClaim, publishRevision } from "../../services/ai/recommendationHistory.repository.ts";

vi.mock("../../services/ai/groq.provider.ts", () => ({ createGroqProvider: vi.fn() }));
const owner = String(userId);
const grant = (expectedRevision = 0) => ({ accepted: true, disclosureVersion: AI_CONSENT_VERSION, expectedRevision });
const generate = vi.fn();
const query = () => AIRecommendationHistory.findOne({ userId }).select("+revisions +attempt").lean();

async function plan() {
    const bench = exerciseSeed.find(e => e.slug === "barbell-bench-press")!;
    await Exercise.create(bench);
    const program = await WorkoutProgram.create({
        userId, name: "Synthetic history program", isDraft: false,
        days: [{ name: "Synthetic day", muscleGroups: bench.primaryMuscles,
            exercises: [{ name: bench.name, sets: 3, options: [{ exerciseSlug: bench.slug, minReps: 8, maxReps: 12, restSeconds: 90, perSide: false }] }],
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
