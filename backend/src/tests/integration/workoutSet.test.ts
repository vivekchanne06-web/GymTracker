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


// ==========================================
// WORKOUT SET MANAGEMENT
// ==========================================

describe("Workout Set API", () => {

    let sessionId: string;
    let exercisePath: string;


    // Prepare a new workout before every test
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

        exercisePath =
            `/api/workouts/${sessionId}/exercises/0`;

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // ==========================================
    // UPDATE SET
    // ==========================================

    it("should update weight and repetitions", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                reps: 10
            });

        expect(response.status).toBe(200);

        const set = response.body.data.exercises[0].sets[0];

        expect(set).toMatchObject({
            weight: 45,
            reps: 10,
            completed: false
        });

    });


    it("should mark a set as completed", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                reps: 10,
                completed: true
            });

        expect(response.status).toBe(200);

        // Verify actual database persistence
        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(session?.exercises[0].sets[0])
            .toMatchObject({
                weight: 45,
                reps: 10,
                completed: true
            });

    });


    it("should allow repetitions beyond recommended range", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 40,
                reps: 20,
                completed: true
            });

        expect(response.status).toBe(200);

        expect(
            response.body.data.exercises[0].sets[0].reps
        ).toBe(20);

    });


    it("should allow zero weight", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 0,
                reps: 10,
                completed: true
            });

        expect(response.status).toBe(200);

        expect(
            response.body.data.exercises[0].sets[0].weight
        ).toBe(0);

    });


    // ==========================================
    // INVALID SET DATA
    // ==========================================

    it.each([
        {
            name: "negative weight",
            body: { weight: -10 }
        },
        {
            name: "negative repetitions",
            body: { reps: -5 }
        },
        {
            name: "decimal repetitions",
            body: { reps: 2.5 }
        },
        {
            name: "string weight",
            body: { weight: "45" }
        },
        {
            name: "invalid completed value",
            body: { completed: "true" }
        }
    ])("should reject $name", async ({ body }) => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send(body);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });


    it("should reject completion without repetitions", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                completed: true
            });

        expect(response.status).toBe(400);

        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(
            session?.exercises[0].sets[0].completed
        ).toBe(false);

    });


    it("should reject completion with zero repetitions", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                reps: 0,
                completed: true
            });

        expect(response.status).toBe(400);

    });


    it.each([0, -1, 100])(
        "should reject invalid set number %s",
        async (setNumber) => {

            const response = await client(app)
                .patch(
                    `${exercisePath}/sets/${setNumber}`
                )
                .send({ weight: 45 });

            expect([400, 404])
                .toContain(response.status);

            expect(response.body.success).toBe(false);

        }
    );


    // ==========================================
    // ADD SET
    // ==========================================

    it("should add a new empty set", async () => {

        const response = await client(app)
            .post(`${exercisePath}/sets`);

        expect(response.status).toBe(200);

        const sets =
            response.body.data.exercises[0].sets;

        expect(sets).toHaveLength(4);

        expect(sets[3]).toMatchObject({
            setNumber: 4,
            completed: false
        });

    });


    // ==========================================
    // REMOVE SET
    // ==========================================

    it("should remove a set", async () => {

        const response = await client(app)
            .delete(`${exercisePath}/sets/3`);

        expect(response.status).toBe(200);

        expect(
            response.body.data.exercises[0].sets
        ).toHaveLength(2);

    });


    it("should renumber sets after removing a middle set", async () => {

        const response = await client(app)
            .delete(`${exercisePath}/sets/2`);

        expect(response.status).toBe(200);

        const sets =
            response.body.data.exercises[0].sets;

        expect(
            sets.map(
                (set: { setNumber: number }) => set.setNumber
            )
        ).toEqual([1, 2]);

    });


    // ==========================================
    // MAXIMUM SET LIMIT
    // ==========================================

    it("should reject adding more than 30 sets", async () => {

        const session = await WorkoutSession.findById(
            sessionId
        );

        if (!session) {
            throw new Error("Test workout not found");
        }

        // Prepare a workout with exactly 30 sets
        session.exercises[0].sets = Array.from(
            { length: 30 },
            (_, index) => ({
                setNumber: index + 1,
                completed: false
            })
        );

        session.markModified("exercises");

        await session.save();

        const response = await client(app)
            .post(`${exercisePath}/sets`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

        // Verify failed request did not modify the data
        const savedSession = await WorkoutSession.findById(
            sessionId
        );

        expect(savedSession?.exercises[0].sets)
            .toHaveLength(30);

    });


    // ==========================================
    // NON-EDITABLE WORKOUT
    // ==========================================

    it("should reject set updates on a cancelled workout", async () => {

        const cancelled = await client(app)
            .patch(`/api/workouts/${sessionId}/cancel`)
            .send({});

        expect(cancelled.status).toBe(200);

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 50,
                reps: 10
            });

        expect([400, 409]).toContain(response.status);

        expect(response.body.success).toBe(false);

    });

});