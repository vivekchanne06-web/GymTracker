import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    afterAll,
    vi
} from "vitest";

import { client, userId, restOnSunday } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    WorkoutStatus
} from "../../types/workoutSession.types.ts";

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
// REUSABLE TEST HELPERS
// ==========================================

// Start a workout and return the session
const startTestWorkout = async () => {

    const response = await client(app)
        .post("/api/workouts/start")
        .send({});

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    return response.body.data;
};

// Complete the first set of a workout
const completeFirstSet = async (sessionId: string) => {

    const response = await client(app)
        .patch(
            `/api/workouts/${sessionId}/exercises/0/sets/1`
        )
        .send({
            weight: 45,
            reps: 10,
            completed: true
        });

    expect(response.status).toBe(200);
};


// ==========================================
// WORKOUT SESSION TESTS
// ==========================================

describe("Workout Session API", () => {

    beforeEach(async () => {

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

        // Fixed Thursday in Indian Standard Time
        vi.useFakeTimers({ toFake: ["Date"] });

        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

    });


    afterEach(() => {

        vi.useRealTimers();

    });


    // ==========================================
    // ACTIVE WORKOUT
    // ==========================================

    it("should return null when no active workout exists", async () => {

        const response = await client(app)
            .get("/api/workouts/active");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeNull();

    });

    it("completes a cardio-only freestyle workout", async () => {
    const start = await client(app)
        .post("/api/workouts/start")
        .send({ freestyle: true });

    expect(start.status).toBe(200);
    expect(start.body.data.exercises).toHaveLength(0);
    expect(start.body.data.workoutPlanId).toBeUndefined();

    const sessionId = start.body.data._id;

    const cardio = await client(app)
        .post(`/api/workouts/${sessionId}/cardio`)
        .send({
            type: "Walking",
            intensity: "Low",
            durationMinutes: 20
        });

    expect(cardio.status).toBe(200);

    const finish = await client(app)
        .patch(`/api/workouts/${sessionId}/finish`)
        .send({});

    expect(finish.status).toBe(200);
    expect(finish.body.data.status)
        .toBe(WorkoutStatus.COMPLETED);
});


    // ==========================================
    // START WORKOUT
    // ==========================================

    it("should start a workout with preloaded exercises", async () => {

        const session = await startTestWorkout();

        expect(session._id).toBeDefined();

        expect(session.day).toBe(1);

        expect(session.status)
            .toBe(WorkoutStatus.IN_PROGRESS);

        expect(session.exercises).toHaveLength(1);

        expect(session.exercises[0].exerciseSlug)
            .toBe("barbell-bench-press");

        expect(session.exercises[0].sets)
            .toHaveLength(3);

        expect(session.exercises[0].sets[0].completed)
            .toBe(false);

        // Verify database persistence
        const savedSession = await WorkoutSession.findById(
            session._id
        );

        expect(savedSession).not.toBeNull();

    });


    // ==========================================
    // RESUME WORKOUT
    // ==========================================

    it("should resume an existing active workout", async () => {

        const firstSession = await startTestWorkout();

        const secondSession = await startTestWorkout();

        expect(secondSession._id)
            .toBe(firstSession._id);

        const count = await WorkoutSession.countDocuments({
            status: WorkoutStatus.IN_PROGRESS
        });

        expect(count).toBe(1);

    });


    // ==========================================
    // CANCEL WORKOUT
    // ==========================================

    it("should cancel a workout without advancing rotation", async () => {

        const session = await startTestWorkout();

        const response = await client(app)
            .patch(`/api/workouts/${session._id}/cancel`)
            .send({});

        expect(response.status).toBe(200);

        expect(response.body.data.status)
            .toBe(WorkoutStatus.CANCELLED);

        const activeResponse = await client(app)
            .get("/api/workouts/active");

        expect(activeResponse.body.data).toBeNull();

        const nextWorkout = await client(app)
            .get("/api/workout-plans/next");

        expect(nextWorkout.status).toBe(200);
        expect(nextWorkout.body.data.day).toBe(1);

        // User should be able to restart a cancelled workout
        const restartedSession = await startTestWorkout();

        expect(restartedSession._id)
            .not.toBe(session._id);

        expect(restartedSession.day).toBe(1);

    });


    // ==========================================
    // INVALID WORKOUT COMPLETION
    // ==========================================

    it("should reject finishing a workout without completed sets", async () => {

        const session = await startTestWorkout();

        const response = await client(app)
            .patch(`/api/workouts/${session._id}/finish`)
            .send({});

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

        // Failed request should not change workout status
        const savedSession = await WorkoutSession.findById(
            session._id
        );

        expect(savedSession?.status)
            .toBe(WorkoutStatus.IN_PROGRESS);

    });


    // ==========================================
    // COMPLETE WORKOUT
    // ==========================================

    it("should complete a workout and advance rotation", async () => {

        const session = await startTestWorkout();

        await completeFirstSet(session._id);

        const response = await client(app)
            .patch(`/api/workouts/${session._id}/finish`)
            .send({
                notes: "Test workout completed"
            });

        expect(response.status).toBe(200);

        expect(response.body.data.status)
            .toBe(WorkoutStatus.COMPLETED);

        expect(response.body.data.completedAt)
            .toBeDefined();

        const activeResponse = await client(app)
            .get("/api/workouts/active");

        expect(activeResponse.body.data).toBeNull();

        const nextWorkout = await client(app)
            .get("/api/workout-plans/next");

        expect(nextWorkout.status).toBe(200);
        expect(nextWorkout.body.data.day).toBe(2);

    });


    // ==========================================
    // DUPLICATE DAILY WORKOUT
    // ==========================================

    it("should reject another workout after today's completion", async () => {

        const session = await startTestWorkout();

        await completeFirstSet(session._id);

        const finished = await client(app)
            .patch(`/api/workouts/${session._id}/finish`)
            .send({});

        expect(finished.status).toBe(200);

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);

        expect(await WorkoutSession.countDocuments())
            .toBe(1);

    });


    // ==========================================
    // SKIP WORKOUT
    // ==========================================

    it("should skip a workout without advancing rotation", async () => {

        const response = await client(app)
            .post("/api/workouts/skip")
            .send({
                reason: "Personal commitment"
            });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const skippedSession = await WorkoutSession.findOne({
            status: WorkoutStatus.SKIPPED
        });

        expect(skippedSession).not.toBeNull();

        expect(skippedSession?.day).toBe(1);

        const nextWorkout = await client(app)
            .get("/api/workout-plans/next");

        expect(nextWorkout.status).toBe(200);
        expect(nextWorkout.body.data.day).toBe(1);

    });


    // ==========================================
    // SUNDAY REST DAY
    // ==========================================

    it("should reject starting a workout on Sunday", async () => {
        await restOnSunday();

        vi.setSystemTime(
            new Date("2026-12-13T06:00:00Z")
        );

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect([400, 409]).toContain(response.status);
        expect(response.body.success).toBe(false);

        expect(await WorkoutSession.countDocuments())
            .toBe(0);

    });

});