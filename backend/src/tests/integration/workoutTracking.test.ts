import { beforeEach, describe, expect, it } from "vitest";
import Exercise from "../../models/exercise.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { client, signIn, userId } from "../fixtures/session.fixture.ts";
import "../setup.ts";

const { default: app } = await import("../../app.ts");
const workouts = "/api/workouts";

const examples = [
    {
        slug: "single-arm-dumbbell-row", mode: TrackingType.WEIGHT_REPS,
        missing: { reps: 8 }, actual: { reps: 8, weight: 22.5 }
    },
    {
        slug: "pull-ups", mode: TrackingType.REPS,
        missing: { bodyweight: 78 }, actual: { reps: 6, bodyweight: 78, additionalWeight: 10, durationSeconds: 4 }
    },
    {
        slug: "standing-hamstring-stretch", mode: TrackingType.DURATION,
        missing: { reps: 3 }, actual: { durationSeconds: 30, reps: 3 }
    },
    {
        slug: "farmers-walk", mode: TrackingType.WEIGHT_DURATION,
        missing: { weight: 30 }, actual: { weight: 30, durationSeconds: 45 }
    },
    {
        slug: "treadmill-walk", mode: TrackingType.DURATION_DISTANCE,
        missing: { durationSeconds: 300 }, actual: {
            durationSeconds: 300, distance: 0.5, speed: 6, incline: 4, calories: 25, calorieSource: "equipment"
        }
    },
    {
        slug: "stationary-bike", mode: TrackingType.DURATION_RESISTANCE,
        missing: { durationSeconds: 240, distance: 0.8 },
        actual: { durationSeconds: 240, distance: 0.8, resistance: 0, calories: 9 }
    },
    {
        slug: "band-row", mode: TrackingType.RESISTANCE_REPS,
        missing: { reps: 15 }, actual: { reps: 15, band: "Medium loop" }
    },
    {
        slug: "assisted-pull-ups", mode: TrackingType.RESISTANCE_REPS,
        missing: { reps: 5, bodyweight: 72 },
        actual: { reps: 5, bodyweight: 72, assistanceWeight: 22, assistanceLevel: 3 }
    },
    {
        slug: "stair-climber", mode: TrackingType.DURATION,
        missing: { resistance: 5 }, actual: { durationSeconds: 90, resistance: 5, calories: 0, calorieSource: "user" }
    },
    {
        slug: "dead-hang", mode: TrackingType.DURATION,
        missing: { bodyweight: 71 }, actual: { durationSeconds: 20, bodyweight: 71, additionalWeight: 5 }
    },
    {
        slug: "thoracic-rotation", mode: TrackingType.REPS,
        missing: { durationSeconds: 20 }, actual: { reps: 6, durationSeconds: 20 }
    }
];

async function startExercise(slug: string) {
    const api = client(app);
    const response = await api.post(`${workouts}/start`).send({ mode: "freestyle" }).expect(200);
    const id = response.body.data._id;
    const exercisePath = `${workouts}/${id}/exercises/0`;
    const added = await api.post(`${workouts}/${id}/exercises`).send({ exerciseSlug: slug, sets: 2 }).expect(200);
    return { api, id, exercisePath, exercise: added.body.data.exercises[0] };
}

describe("Workout exercise tracking", () => {
    beforeEach(async () => {
        const slugs = new Set(examples.map(example => example.slug));
        await Exercise.insertMany(exerciseSeed.filter(exercise => slugs.has(exercise.slug)));
    });

    it.each(examples)("validates and persists $slug ($mode)", async ({ slug, mode, missing, actual }) => {
        const { api, id, exercisePath, exercise } = await startExercise(slug);
        expect(exercise.trackingType).toBe(mode);
        expect(exercise.sets).toHaveLength(2);
        if (slug === "single-arm-dumbbell-row") {
            expect(exercise).toMatchObject({ equipment: Equipment.DUMBBELL, perSide: true });
        }

        await api.patch(`${exercisePath}/sets/1`).send({ ...missing, completed: true }).expect(400);
        const draft = (await api.get(`${workouts}/active`).expect(200)).body.data;
        expect(draft.exercises[0].sets[0]).toEqual(exercise.sets[0]);

        await api.patch(`${exercisePath}/sets/1`).send(actual).expect(200);
        const updated = await api.patch(`${exercisePath}/sets/1`).send({ completed: true }).expect(200);
        const expected = { ...actual, completed: true };
        expect(updated.body.data.exercises[0].sets[0]).toMatchObject(expected);
        expect((await api.get(`/api/workout-history/${id}`).expect(200)).body.data.exercises[0].sets[0])
            .toMatchObject(expected);
    });

    it("rejects unrelated and malformed metrics without changing the completed set", async () => {
        const { api, exercisePath } = await startExercise("pull-ups");
        const path = `${exercisePath}/sets/1`;
        const initial = { reps: 6, bodyweight: 76, assistanceLevel: 0, completed: true };
        await api.patch(path).send(initial).expect(200);

        for (const payload of [
            [], {}, { weight: 15 }, { speed: 8 }, { bodyweight: 0 }, { additionalWeight: "10" },
            { reps: Number.MAX_SAFE_INTEGER + 1 }, { reps: null },
            { additionalWeight: 10, assistanceWeight: 5 }, { setNumber: 2 }
        ]) {
            await api.patch(path).send(payload).expect(400);
        }
        const response = await api.get(`${workouts}/active`).expect(200);
        expect(response.body.data.exercises[0].sets[0]).toMatchObject(initial);
    });

    it("clears optional reported fields, preserves zero values and rejects invalid reports", async () => {
        const { api, exercisePath } = await startExercise("treadmill-walk");
        const path = `${exercisePath}/sets/1`;
        await api.patch(path).send({ durationSeconds: 60, distance: 0.1, completed: true }).expect(200);
        await api.patch(path).send({ calorieSource: "equipment" }).expect(400);
        await api.patch(path).send({ calories: 3, calorieSource: "estimated" }).expect(400);
        await api.patch(path).send({ calories: -1 }).expect(400);
        await api.patch(path).send({ calories: 0, calorieSource: "equipment", incline: 0 }).expect(200);
        const cleared = await api.patch(path).send({ calories: null, calorieSource: null }).expect(200);
        expect(cleared.body.data.exercises[0].sets[0]).not.toHaveProperty("calories");
        expect(cleared.body.data.exercises[0].sets[0]).not.toHaveProperty("calorieSource");
        expect(cleared.body.data.exercises[0].sets[0]).toMatchObject({ incline: 0, completed: true });
    });

    it("keeps legacy set values and uses the saved tracking type when catalog metadata changed", async () => {
        const session = await WorkoutSession.create({
            userId, split: "Legacy", day: 1,
            exercises: [{
                exerciseSlug: "treadmill-walk", trackingType: TrackingType.DURATION, perSide: false,
                skipped: false, sets: [{ setNumber: 1, weight: 6, completed: false }]
            }]
        });
        const api = client(app);
        const path = `${workouts}/${session._id}/exercises/0/sets/1`;
        const updated = await api.patch(path).send({ durationSeconds: 120, speed: 4, completed: true }).expect(200);
        expect(updated.body.data.exercises[0]).not.toHaveProperty("exerciseType");
        expect(updated.body.data.exercises[0].sets[0]).toMatchObject({
            weight: 6, durationSeconds: 120, speed: 4, completed: true
        });
        await api.patch(path).send({ weight: 7 }).expect(400);
        const cleared = await api.patch(path).send({ weight: null }).expect(200);
        expect(cleared.body.data.exercises[0].sets[0]).not.toHaveProperty("weight");
    });

    it("retains mobility notes in history and scopes writes to the workout owner", async () => {
        const { api, id, exercisePath } = await startExercise("standing-hamstring-stretch");
        const path = `${exercisePath}/notes`;
        const other = client(app, await signIn());
        await other.patch(path).send({ notes: "Other account" }).expect(404);
        await api.patch(path).send({ notes: 123 }).expect(400);
        await api.patch(path).send({ notes: "x".repeat(2001) }).expect(400);
        await api.patch(path).send({ notes: "Temporary" }).expect(200);
        const cleared = await api.patch(path).send({ notes: null }).expect(200);
        expect(cleared.body.data.exercises[0]).not.toHaveProperty("notes");
        await api.patch(path).send({ notes: "  Hold each stretch gently  " }).expect(200);
        await api.patch(`${exercisePath}/sets/1`).send({ durationSeconds: 30, completed: true }).expect(200);
        await api.patch(`${workouts}/${id}/finish`).send({}).expect(200);
        const history = await api.get(`/api/workout-history/${id}`).expect(200);
        expect(history.body.data.exercises[0]).toMatchObject({
            notes: "Hold each stretch gently", exerciseType: ExerciseType.MOBILITY
        });
        await api.patch(path).send({ notes: "After finish" }).expect(409);
    });

    it("returns observed assistance separately from weight in previous performance", async () => {
        const { api, id, exercisePath } = await startExercise("assisted-pull-ups");
        const actual = { reps: 6, bodyweight: 80, assistanceWeight: 15 };
        await api.patch(`${exercisePath}/sets/1`).send({ ...actual, completed: true }).expect(200);
        await api.patch(`${workouts}/${id}/finish`).send({}).expect(200);
        const response = await api.get("/api/exercises/assisted-pull-ups/previous").expect(200);
        expect(response.body.data).toMatchObject({ totalVolume: 0, maxWeight: null, sets: [actual] });
        expect(response.body.data.sets[0]).not.toHaveProperty("weight");
    });
});
