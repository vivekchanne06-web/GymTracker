import { beforeEach, expect, it } from "vitest";
import { Types } from "mongoose";
import Exercise from "../../models/exercise.model.ts";
import WorkoutPlan, { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { TrackingType } from "../../types/exercise.types.ts";
import { WorkoutSetType, WorkoutStatus } from "../../types/workoutSession.types.ts";
import { client, deviceCookie, signIn, userId } from "../fixtures/session.fixture.ts";
import { testWorkoutPlans } from "../fixtures/workoutPlan.fixture.ts";
import "../setup.ts";

const { default: app } = await import("../../app.ts");
const root = "/api/workouts";
const history = "/api/workout-history";

beforeEach(async () => {
    const included = ["barbell-bench-press", "dumbbell-bench-press", "single-arm-dumbbell-row", "pull-ups", "cat-cow"];
    await Exercise.insertMany(exerciseSeed.filter(exercise => included.includes(exercise.slug)));
});

async function start(mode?: "freestyle") {
    const api = client(app);
    const session = (await api.post(`${root}/start`).send(mode ? { mode } : {}).expect(200)).body.data;
    return { api, session, path: `${root}/${session._id}` };
}

it("keeps performed sets and planned lineage when swapping equipment", async () => {
    await WorkoutPlan.create({ ...testWorkoutPlans[0], userId });
    const { api, path, session } = await start();
    const exercise = `${path}/exercises/${session.exercises[0].exerciseId}`;
    const completed = (await api.patch(`${exercise}/sets/1`).send({ weight: 40, reps: 8, completed: true }).expect(200))
        .body.data;
    await api.patch(`${exercise}/replace`).send({ newExerciseSlug: "pull-ups" }).expect(400);
    await api.patch(`${exercise}/replace`)
        .send({ newExerciseSlug: "pull-ups", substitution: true, version: session.__v }).expect(409);
    const replacement = (await api.patch(`${exercise}/replace`)
        .send({ newExerciseSlug: "pull-ups", substitution: true, reason: "Bench unavailable", version: completed.__v })
        .expect(200)).body.data;
    expect(replacement.planSnapshot).toEqual(session.planSnapshot);
    expect(replacement.exercises[0].sets).toMatchObject([{ weight: 40, reps: 8, completed: true }]);
    expect(replacement.exercises[1]).toMatchObject({
        exerciseSlug: "pull-ups", plannedExerciseSlug: "barbell-bench-press", plannedSlotIndex: 0,
        replacedExerciseSlug: "barbell-bench-press", replacedExerciseId: session.exercises[0].exerciseId,
        replacementReason: "Bench unavailable", sets: [{ plannedSetNumber: 2 }, { plannedSetNumber: 3 }]
    });
    const removed = (await api.delete(`${path}/exercises/${replacement.exercises[1].exerciseId}`)
        .send({ removePlanned: true, version: replacement.__v }).expect(200)).body.data;
    expect(removed.exercises).toHaveLength(1);
    expect(removed.planSnapshot).toEqual(session.planSnapshot);
});

it("allows owners to substitute a private exercise and hides it from other accounts", async () => {
    const { api, path } = await start("freestyle");
    const other = client(app, await signIn());
    const privateExercise = (await other.post("/api/custom-exercises").send({
        name: "Private Assisted Row", primaryMuscles: ["Back"], secondaryMuscles: [],
        equipment: "Cable", exerciseType: "Compound", category: "Strength", trackingType: "Weight and Reps",
        movementPattern: "Horizontal Pull", difficulty: "Beginner", instructions: ["Pull with control."]
    }).expect(201)).body.data;
    await api.post(`${path}/exercises`).send({ exerciseSlug: "pull-ups" }).expect(200);
    await api.patch(`${path}/exercises/0/replace`)
        .send({ newExerciseSlug: privateExercise.slug, substitution: true }).expect(404);

    const owned = (await other.post(`${root}/start`).send({ mode: "freestyle" }).expect(200)).body.data;
    const ownedPath = `${root}/${owned._id}/exercises`;
    await other.post(ownedPath).send({ exerciseSlug: "pull-ups" }).expect(200);
    const replacement = (await other.patch(`${ownedPath}/0/replace`)
        .send({ newExerciseSlug: privateExercise.slug, substitution: true }).expect(200)).body.data;
    expect(replacement.exercises[0]).toMatchObject({ exerciseSlug: privateExercise.slug, replacedExerciseSlug: "pull-ups" });
});

it("normalizes known loads once, counts only performed sides and restores rest from a second device", async () => {
    const { api, session, path } = await start("freestyle");
    const second = client(app, await deviceCookie(userId));
    const extra = `${path}/exercises`;
    for (const exerciseSlug of ["dumbbell-bench-press", "single-arm-dumbbell-row", "barbell-bench-press", "pull-ups"]) {
        await api.post(extra).send({ exerciseSlug, sets: 3, plannedRestSeconds: 75 }).expect(200);
    }
    const set = (index: number, number = 1) => api.patch(`${extra}/${index}/sets/${number}`);
    await set(0).send({ weight: 20, reps: 10, loadBasis: "per-dumbbell", completed: true }).expect(400);
    await set(0).send({
        weight: 20, reps: 10, loadUnit: "lb", loadBasis: "per-dumbbell", implementCount: 2, completed: true
    }).expect(200);
    await set(0, 2).send({ left: { reps: 4, weight: 10 }, loadBasis: "total-external" }).expect(400);
    await set(1).send({ left: { reps: 5, weight: 15 }, loadBasis: "per-side", completed: true }).expect(200);
    await set(1, 2).send({
        left: { reps: 4, weight: 10 }, right: { reps: 6, weight: 12 }, loadBasis: "total-external", completed: true
    }).expect(200);
    await set(2).send({ weight: 15, reps: 5, loadBasis: "per-side", equipmentWeight: 20, completed: true }).expect(200);
    await set(2, 2).send({ weight: 40, reps: 5, loadBasis: "per-side", completed: true }).expect(200);
    await set(3).send({ reps: 2, additionalWeight: 10, loadUnit: "kg", completed: true }).expect(200);
    await set(3, 2).send({ reps: 3, assistanceWeight: 20, loadBasis: "assistance", completed: true }).expect(200);
    await set(3, 3).send({ reps: 4, bodyweight: 70, completed: true }).expect(200);
    const restored = (await second.get(`${root}/active`).expect(200)).body.data;
    expect(restored.restTimer).toMatchObject({
        exerciseId: restored.exercises[3].exerciseId, setId: restored.exercises[3].sets[2].setId, plannedRestSeconds: 75
    });
    expect(Date.parse(restored.restTimer.endsAt) - Date.parse(restored.restTimer.completedAt)).toBe(75000);
    await api.patch(`${path}/finish`).send({}).expect(200);
    const summary = (await api.get(`${history}/${session._id}/summary`).expect(200)).body.data;
    expect(summary.totalReps).toBe(44);
    expect(summary.totalVolume).toBeCloseTo(40 * 0.45359237 * 10 + 75 + 112 + 250 + 20);
});

it("persistently deduplicates concurrent set additions and never exposes request receipts", async () => {
    const { api, path } = await start("freestyle");
    const second = client(app, await deviceCookie(userId));
    const session = (await api.post(`${path}/exercises`).send({ exerciseSlug: "pull-ups", sets: 1 }).expect(200)).body.data;
    const setPath = `${path}/exercises/${session.exercises[0].exerciseId}/sets`;
    const attempts = await Promise.all([api, second].map(device =>
        device.post(setPath).set("Idempotency-Key", "tablet-1").send({ version: session.__v, reps: 4, status: "completed" })
    ));
    for (const response of attempts) {
        expect(response.status).toBe(200);
        expect(response.body.data.exercises[0].sets).toHaveLength(2);
        expect(response.body.data).not.toHaveProperty("setRequests");
    }
    const added = attempts[0]!.body.data.exercises[0].sets[1];
    await api.delete(`${setPath}/${added.setId}`).expect(200);
    const replay = await api.post(setPath).set("Idempotency-Key", "tablet-1")
        .send({ status: "completed", reps: 4, version: session.__v }).expect(200);
    expect(replay.body.data.exercises[0].sets).toHaveLength(1);
    await api.post(setPath).set("Idempotency-Key", "tablet-1").send({ reps: 8 }).expect(409);
    await api.post(setPath).set("Idempotency-Key", "invalid key").send({}).expect(400);
});

it("keeps feedback and revision-checked corrections owner-scoped without altering completion", async () => {
    const { api, path, session } = await start("freestyle");
    const other = client(app, await signIn());
    await api.post(`${path}/exercises`).send({ exerciseSlug: "pull-ups" }).expect(200);
    await api.patch(`${path}/exercises/0/sets/1`).send({ reps: 5, completed: true }).expect(200);
    const finished = (await api.patch(`${path}/finish`).send({ outcome: "partial", notes: "Old" }).expect(200)).body.data;
    const correction = `${history}/${session._id}/correction`;
    await other.patch(`${path}/feedback`).send({ feedback: { difficulty: 3 } }).expect(404);
    await other.patch(correction).send({ version: finished.__v, fields: { notes: "Other" } }).expect(404);
    await api.patch(`${path}/feedback`).send({ feedback: { fatigue: 6 } }).expect(400);
    await api.patch(`${path}/feedback`).send({ feedback: { diagnosis: "invalid" } }).expect(400);
    await api.patch(`${path}/feedback`).send({ feedback: {
        discomfort: [{ exerciseSlug: "cat-cow", severity: 2 }]
    } }).expect(400);
    const withFeedback = (await api.patch(`${path}/feedback`).send({
        version: finished.__v,
        feedback: { difficulty: 3, energy: 4, fatigue: 2, completionPercent: 50, notes: "Short",
            discomfort: [{ exerciseSlug: "pull-ups", severity: 2, notes: "Grip discomfort" }] }
    }).expect(200)).body.data;
    expect(withFeedback.feedback).toMatchObject({ energy: 4, fatigue: 2, discomfort: [{ severity: 2 }] });
    const ref = { exercise: withFeedback.exercises[0].exerciseId, set: withFeedback.exercises[0].sets[0].setId };
    await api.patch(correction).send({ ...ref, version: withFeedback.__v, fields: { status: "skipped" } }).expect(400);
    const corrected = (await api.patch(correction)
        .send({ ...ref, version: withFeedback.__v, fields: { reps: 6, rpe: 7 } }).expect(200)).body.data;
    expect(corrected).toMatchObject({
        status: WorkoutStatus.PARTIAL, completedAt: finished.completedAt, advancesRotation: false,
        corrections: [{ fields: ["reps", "rpe"], previous: { reps: 5, rpe: null } }]
    });
    expect(corrected.exercises[0].sets[0]).toMatchObject({
        reps: 6, rpe: 7, completedAt: finished.exercises[0].sets[0].completedAt
    });
    await api.patch(correction).send({ version: withFeedback.__v, fields: { notes: "Stale" } }).expect(409);
    const notes = (await api.patch(correction)
        .send({ version: corrected.__v, fields: { notes: "Corrected note" } }).expect(200)).body.data;
    expect(notes.notes).toBe("Corrected note");
    const cleared = (await api.patch(`${path}/feedback`).send({ feedback: null }).expect(200)).body.data;
    expect(cleared).not.toHaveProperty("feedback");
});

it("filters historical local dates and legacy program aliases and retrieves the latest working sets", async () => {
    const api = client(app);
    const alias = new Types.ObjectId();
    const programId = new Types.ObjectId();
    await WorkoutProgram.collection.insertOne({ _id: programId, userId, schemaVersion: 2, legacyDayIds: [alias] });
    const workout = (status: WorkoutStatus, startedAt: string, setType: WorkoutSetType) => WorkoutSession.create({
        userId, status, startedAt: new Date(startedAt), completedAt: new Date(startedAt), split: "Foundations", day: 1,
        workoutPlanId: alias, timezone: "Asia/Kolkata",
        exercises: [{
            exerciseSlug: "pull-ups", trackingType: TrackingType.REPS, perSide: false, skipped: false,
            sets: [{ setNumber: 1, setType, reps: 6, completed: true }]
        }]
    });
    await workout(WorkoutStatus.COMPLETED, "2026-04-03T18:00:00Z", WorkoutSetType.WORKING);
    const working = await workout(WorkoutStatus.PARTIAL, "2026-04-03T19:00:00Z", WorkoutSetType.WORKING);
    await workout(WorkoutStatus.COMPLETED, "2026-04-04T19:00:00Z", WorkoutSetType.WARM_UP);
    await api.patch("/api/preferences").send({ timezone: "UTC" }).expect(200);
    const filtered = (await api.get(history).query({
        from: "2026-04-04", to: "2026-04-04", programId: String(programId),
        exerciseSlug: "pull-ups", status: "all", page: 1, limit: 1
    }).expect(200)).body.data;
    expect(filtered.pagination.total).toBe(1);
    expect(filtered.workouts[0]._id).toBe(String(working._id));
    for (const query of [{ from: "bad" }, { programId: "other" }, { exerciseSlug: "!invalid" }, { status: "draft" }]) {
        await api.get(history).query(query).expect(400);
    }
    const last = (await api.get("/api/exercises/pull-ups/previous").query({ workingOnly: true }).expect(200)).body.data;
    expect(last).toMatchObject({ sessionId: String(working._id), totalSets: 1, sets: [{ reps: 6, setType: "working" }] });
});
