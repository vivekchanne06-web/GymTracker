import { describe, expect, it } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import "../setup.ts";
import { client, signIn, userId } from "../fixtures/session.fixture.ts";
import app from "../../app.ts";
import Exercise from "../../models/exercise.model.ts";
import Profile from "../../models/profile.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { WorkoutScheduleMode } from "../../types/workoutPlan.types.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import { AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import { AI_CHECK_IN_VERSION, type AIReadinessCheckIn } from "../../services/ai/safety.policy.ts";
import { consumeCheckedWorkoutContext, prepareCheckedWorkoutContext, revalidateCheckedWorkoutContext } from "../../services/ai/safety.service.ts";

const path = "/api/v1/ai/check-in";
const consentPath = "/api/v1/ai/consent";
const grant = { accepted: true, disclosureVersion: AI_CONSENT_VERSION, expectedRevision: 0 };
const owner = String(userId);

async function setupPlan() {
    const bench = exerciseSeed.find(e => e.slug === "barbell-bench-press")!;
    await Exercise.create(bench);
    const program = await WorkoutProgram.create({
        userId, name: "Synthetic program", isDraft: false,
        days: [{ name: "Synthetic day", muscleGroups: bench.primaryMuscles,
            exercises: [{ name: bench.name, sets: 3, options: [{ exerciseSlug: bench.slug, minReps: 8, maxReps: 12, restSeconds: 90, perSide: false }] }],
        }],
        schedule: { mode: WorkoutScheduleMode.ROTATION, paused: false, weekdays: [], advanceOnSkip: false },
    });
    await Profile.create({ userId, activeWorkoutPlanId: program._id,
        fitnessGoals: [FitnessGoal.STRENGTH], preferences: { timezone: "UTC", restDays: [] } });
    return program;
}
function answer(target: AIReadinessCheckIn["target"]): AIReadinessCheckIn {
    return {
        version: AI_CHECK_IN_VERSION, target, fatigue: "moderate", recovery: "fair",
        symptoms: { chestPainOrPressure: "no", unusualBreathlessness: "no", dizzinessOrFaintness: "no", significantPainOrInjury: "no", otherConcerningSymptoms: "no" },
    };
}

describe("check-in form, real schedule and checked context", () => {
    it("requires auth/consent and resolves only the owner's upcoming plan without accepting any override", async () => {
        const program = await setupPlan();
        await request(app).get(path).expect(401);
        const a = client(app);
        await a.get(path).expect(403);
        await a.put(consentPath).send(grant).expect(200);
        const form = await a.get(path).expect(200);
        expect(form.headers["cache-control"]).toBe("no-store");
        expect(form.body.data).toMatchObject({ form: { version: AI_CHECK_IN_VERSION }, target: {
            programId: String(program._id), dayId: String(program.days[0]._id), planVersion: program.version,
        } });
        await a.get(path + "?programId=" + String(new Types.ObjectId())).expect(400);
        const otherId = new Types.ObjectId();
        const b = client(app, await signIn(otherId));
        await b.put(consentPath).send(grant).expect(200);
        await Profile.create({ userId: otherId, activeWorkoutPlanId: program._id, preferences: { timezone: "UTC", restDays: [] } });
        const unavailable = await b.get(path).expect(409);
        expect(unavailable.body.code).toBe("NO_UPCOMING_WORKOUT");
        await expect(prepareCheckedWorkoutContext(String(otherId), answer(form.body.data.target))).rejects.toMatchObject({ code: "NO_UPCOMING_WORKOUT" });
    });

    it("blocks local symptom answers but keeps manual routes available and does not persist the check-in", async () => {
        await setupPlan();
        const a = client(app);
        await a.put(consentPath).send(grant).expect(200);
        const form = await a.get(path).expect(200);
        const input = answer(form.body.data.target);
        input.symptoms.significantPainOrInjury = "yes";
        await expect(prepareCheckedWorkoutContext(owner, input)).rejects.toMatchObject({ code: "CHECK_IN_CONCERN" });
        await a.get("/api/workouts/active").expect(200);
        await a.get("/api/profile").expect(200);
        expect(await WorkoutSession.countDocuments({ userId })).toBe(0);
        expect(JSON.stringify(await Profile.findOne({ userId }).lean())).not.toContain("significantPainOrInjury");

        input.symptoms.significantPainOrInjury = "no";
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, input);
        expect(prepared.localOnly.target).toEqual(form.body.data.target);
        const wire = await consumeCheckedWorkoutContext(owner, consent, prepared);
        expect(wire).toBe(JSON.stringify(prepared.providerContext));
        expect(wire).not.toContain("significantPainOrInjury");
        expect(wire).not.toContain("chestPainOrPressure");
        expect(wire).not.toContain(String(userId));
        await revalidateCheckedWorkoutContext(owner, consent, prepared);
        await expect(consumeCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_USED" });
    });

    it("invalidates the check-in when a real program's version changes", async () => {
        const program = await setupPlan();
        const a = client(app);
        await a.put(consentPath).send(grant).expect(200);
        const { body: { data: { target } } } = await a.get(path).expect(200);
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, answer(target));
        await WorkoutProgram.updateOne({ _id: program._id, userId }, { $inc: { version: 1 } });
        await expect(consumeCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        await expect(prepareCheckedWorkoutContext(owner, answer(target))).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        const current = (await a.get(path).expect(200)).body.data.target;
        expect(current.planVersion).toBe(target.planVersion + 1);
        const next = await prepareCheckedWorkoutContext(owner, answer(current));
        expect(next.prepared.localOnly.target).toEqual(current);
    });
});
