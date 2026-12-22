import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    afterAll,
    vi
} from "vitest";

import { client, userId } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    testWorkoutPlans
} from "../fixtures/workoutPlan.fixture.ts";

import {
    testWorkoutExercises
} from "../fixtures/workoutExercise.fixture.ts";

import "../setup.ts";



const { default: app } = await import("../../app.ts");

afterAll(() => {
    vi.unstubAllEnvs();
});


describe("Workout Exercise API", () => {

    let sessionId: string;
    let workoutPath: string;


    // Prepare a fresh workout before every test
    beforeEach(async () => {

        vi.useFakeTimers({ toFake: ["Date"] });

        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect(response.status).toBe(200);

        sessionId = response.body.data._id;

        workoutPath = `/api/workouts/${sessionId}`;

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // Helper to add an extra exercise
    const addExtraExercise = async () => {

        const response = await client(app)
            .post(`${workoutPath}/exercises`)
            .send({
                exerciseSlug: "barbell-squat",
                sets: 3,
                perSide: false
            });

        expect(response.status).toBe(200);

        return response.body.data;

    };


    // ==========================================
    // REPLACE EXERCISE
    // ==========================================

    it("should replace an exercise with a valid alternative", async () => {

        const response = await client(app)
            .patch(`${workoutPath}/exercises/0/replace`)
            .send({
                newExerciseSlug: "dumbbell-bench-press"
            });

        expect(response.status).toBe(200);

        const exercises = response.body.data.exercises;

        expect(exercises).toHaveLength(1);

        expect(exercises[0].exerciseSlug)
            .toBe("dumbbell-bench-press");

        expect(exercises[0].sets).toHaveLength(3);

    });


    it("should reject an exercise outside the allowed alternatives", async () => {

        const response = await client(app)
            .patch(`${workoutPath}/exercises/0/replace`)
            .send({
                newExerciseSlug: "barbell-squat"
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });


    it("should preserve completed sets when replacing an exercise", async () => {

        // Complete the first set
        const updated = await client(app)
            .patch(`${workoutPath}/exercises/0/sets/1`)
            .send({
                weight: 45,
                reps: 10,
                completed: true
            });

        expect(updated.status).toBe(200);


        // Replace remaining sets
        const response = await client(app)
            .patch(`${workoutPath}/exercises/0/replace`)
            .send({
                newExerciseSlug: "dumbbell-bench-press"
            });

        expect(response.status).toBe(200);

        const exercises = response.body.data.exercises;

        expect(exercises).toHaveLength(2);

        // Original completed set must remain
        expect(exercises[0].exerciseSlug)
            .toBe("barbell-bench-press");

        expect(exercises[0].sets).toHaveLength(1);

        expect(exercises[0].sets[0]).toMatchObject({
            weight: 45,
            reps: 10,
            completed: true
        });

        // Remaining sets move to replacement exercise
        expect(exercises[1].exerciseSlug)
            .toBe("dumbbell-bench-press");

        expect(exercises[1].sets).toHaveLength(2);

        expect(
            exercises[1].sets.every(
                (set: { completed: boolean }) =>
                    set.completed === false
            )
        ).toBe(true);

    });


    it("retains skipped and incomplete sets when switching the remaining exercise", async () => {
        const api = client(app);
        const exercisePath = `${workoutPath}/exercises/0`;
        const incomplete = (await api.patch(`${exercisePath}/sets/1`)
            .send({ status: "incomplete", reps: 2, weight: 30, notes: "Stopped early" }).expect(200))
            .body.data.exercises[0].sets[0];
        const skipped = (await api.patch(`${exercisePath}/sets/2`)
            .send({ status: "skipped" }).expect(200)).body.data.exercises[0].sets[1];
        const response = await api.patch(`${exercisePath}/replace`)
            .send({ newExerciseSlug: "dumbbell-bench-press" }).expect(200);
        const [recorded, replacement] = response.body.data.exercises;
        expect(recorded.sets).toMatchObject([
            { setId: incomplete.setId, status: "incomplete", reps: 2, weight: 30, notes: "Stopped early" },
            { setId: skipped.setId, status: "skipped" }
        ]);
        expect(replacement.sets).toHaveLength(1);
        expect(replacement.sets[0]).toMatchObject({ status: "pending", plannedSetNumber: 3 });
    });


    // ==========================================
    // ADD EXERCISE
    // ==========================================

    it("should add an extra exercise", async () => {

        const session = await addExtraExercise();

        expect(session.exercises).toHaveLength(2);

        expect(session.exercises[1].exerciseSlug)
            .toBe("barbell-squat");

        expect(session.exercises[1].sets)
            .toHaveLength(3);

    });


    it("should reject adding an unknown exercise", async () => {

        const response = await client(app)
            .post(`${workoutPath}/exercises`)
            .send({
                exerciseSlug: "unknown-exercise",
                sets: 3
            });

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    it.each([0, -1, 2.5, 31])(
        "should reject adding an exercise with %s sets",
        async (sets) => {

            const response = await client(app)
                .post(`${workoutPath}/exercises`)
                .send({
                    exerciseSlug: "barbell-squat",
                    sets
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);

        }
    );


    // ==========================================
    // SKIP EXERCISE
    // ==========================================

    it("should skip an exercise", async () => {

        const response = await client(app)
            .patch(`${workoutPath}/exercises/0/skip`);

        expect(response.status).toBe(200);

        expect(response.body.data.exercises[0].skipped)
            .toBe(true);

        // Skipping must not delete sets
        expect(response.body.data.exercises[0].sets)
            .toHaveLength(3);

    });


    it("should unskip a skipped exercise", async () => {

        const skipped = await client(app)
            .patch(`${workoutPath}/exercises/0/skip`);

        expect(skipped.status).toBe(200);

        const response = await client(app)
            .patch(`${workoutPath}/exercises/0/unskip`);

        expect(response.status).toBe(200);

        expect(response.body.data.exercises[0].skipped)
            .toBe(false);

    });


    it("should reject set updates on skipped exercises", async () => {

        const skipped = await client(app)
            .patch(`${workoutPath}/exercises/0/skip`);

        expect(skipped.status).toBe(200);

        const response = await client(app)
            .patch(`${workoutPath}/exercises/0/sets/1`)
            .send({
                weight: 45,
                reps: 10
            });

        expect([400, 409]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });


    // ==========================================
    // REMOVE EXERCISE
    // ==========================================

    it("should remove an extra exercise", async () => {

        await addExtraExercise();

        const response = await client(app)
            .delete(`${workoutPath}/exercises/1`);

        expect(response.status).toBe(200);

        expect(response.body.data.exercises)
            .toHaveLength(1);

    });


    it("should reject removing a preloaded exercise", async () => {

        const response = await client(app)
            .delete(`${workoutPath}/exercises/0`);

        expect([400, 409]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });


    it("should reject removing an exercise with completed sets", async () => {

        await addExtraExercise();

        const updated = await client(app)
            .patch(`${workoutPath}/exercises/1/sets/1`)
            .send({
                weight: 60,
                reps: 10,
                completed: true
            });

        expect(updated.status).toBe(200);

        const response = await client(app)
            .delete(`${workoutPath}/exercises/1`);

        expect([400, 409]).toContain(response.status);

        // Verify the exercise was not deleted
        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(session?.exercises).toHaveLength(2);

        expect(session?.exercises[1].sets[0].completed)
            .toBe(true);

    });


    // ==========================================
    // REORDER EXERCISES
    // ==========================================

    it("should reorder workout exercises", async () => {

        await addExtraExercise();

        const response = await client(app)
            .patch(`${workoutPath}/exercises/reorder`)
            .send({
                fromIndex: 1,
                toIndex: 0
            });

        expect(response.status).toBe(200);

        const exercises = response.body.data.exercises;

        expect(exercises[0].exerciseSlug)
            .toBe("barbell-squat");

        expect(exercises[1].exerciseSlug)
            .toBe("barbell-bench-press");

        expect(exercises[0].sets).toHaveLength(3);

    });


    it("should reject invalid reorder indexes", async () => {

        const response = await client(app)
            .patch(`${workoutPath}/exercises/reorder`)
            .send({
                fromIndex: 0,
                toIndex: 100
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });


    // ==========================================
    // INVALID EXERCISE INDEX
    // ==========================================

    it("should reject an invalid exercise index", async () => {

        const response = await client(app)
            .patch(`${workoutPath}/exercises/100/skip`);

        expect([400, 404]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });

});
