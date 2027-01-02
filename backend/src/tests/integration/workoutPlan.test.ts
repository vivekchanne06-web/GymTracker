import {
    describe,
    it,
    expect,
    beforeEach,
    afterAll,
    vi
} from "vitest";

import { client, userId } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    WorkoutStatus
} from "../../types/workoutSession.types.ts";

import {
    TrackingType
} from "../../types/exercise.types.ts";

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


// Create workout history for rotation testing
const createTestSession = async (
    day: number,
    status: WorkoutStatus = WorkoutStatus.COMPLETED
) => {

    const plan = await WorkoutPlan.findOne({ day });

    if (!plan) {
        throw new Error("Test workout plan not found");
    }

    const isCompleted = status === WorkoutStatus.COMPLETED;

    return WorkoutSession.create({
        userId,
        workoutPlanId: plan._id,
        split: plan.split,
        day: plan.day,
        status,

        exercises: [
            {
                exerciseSlug:
                    plan.exercises[0].options[0].exerciseSlug,

                trackingType: TrackingType.WEIGHT_REPS,
                perSide: false,
                skipped: false,

                sets: [
                    {
                        setNumber: 1,
                        weight: 40,
                        reps: 10,
                        completed: isCompleted
                    }
                ]
            }
        ],

        cardio: [],

        startedAt: new Date("2025-01-06T06:00:00Z"),

        ...(isCompleted && {
            completedAt: new Date("2025-01-06T07:00:00Z")
        })
    });
};


describe("Workout Plan API", () => {

    // Prepare independent test data
    beforeEach(async () => {

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

    });


    // Get all workout plans
    it("should return all four workout plans", async () => {

        const response = await client(app)
            .get("/api/workout-plans");

        expect(response.status).toBe(200);

        expect(response.body.success).toBe(true);

        expect(response.body.data).toHaveLength(4);

        const days = response.body.data.map(
            (plan: { day: number }) => plan.day
        );

        expect(days).toEqual([1, 2, 3, 4]);

    });


    // First workout
    it("should return day 1 when no workout history exists", async () => {

        const response = await client(app)
            .get("/api/workout-plans/next");

        expect(response.status).toBe(200);

        expect(response.body.data.day).toBe(1);

    });


    // Default exercise selection
    it("should select the first exercise option by default", async () => {

        const response = await client(app)
            .get("/api/workout-plans/next");

        expect(response.status).toBe(200);

        const exercise = response.body.data.exercises[0];

        expect(exercise.selectedExerciseSlug)
            .toBe("barbell-bench-press");

        expect(exercise.options).toHaveLength(2);

    });


    // Workout rotation
    it.each([
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 1]
    ])(
        "should return day %s rotation to day %s",
        async (completedDay, expectedDay) => {

            await createTestSession(completedDay);

            const response = await client(app)
                .get("/api/workout-plans/next");

            expect(response.status).toBe(200);

            expect(response.body.data.day)
                .toBe(expectedDay);

        }
    );


    // Uncompleted workouts should not advance rotation
    it.each([
        WorkoutStatus.CANCELLED,
        WorkoutStatus.SKIPPED,
        WorkoutStatus.IN_PROGRESS
    ])(
        "should not advance rotation for a %s workout",
        async (status) => {

            await createTestSession(1, status);

            const response = await client(app)
                .get("/api/workout-plans/next");

            expect(response.status).toBe(200);

            expect(response.body.data.day).toBe(1);

        }
    );

});