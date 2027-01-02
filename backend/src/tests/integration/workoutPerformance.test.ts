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

import type {
    IWorkoutSet
} from "../../types/workoutSession.types.ts";

import {
    TrackingType
} from "../../types/exercise.types.ts";

import {
    CardioType,
    CardioIntensity
} from "../../types/workoutPlan.types.ts";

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
// TEST DATA FIXTURES
// ==========================================

const exerciseSlug = "barbell-bench-press";

const completedSets: IWorkoutSet[] = [
    {
        setNumber: 1,
        weight: 45,
        reps: 10,
        completed: true
    },
    {
        setNumber: 2,
        weight: 50,
        reps: 8,
        completed: true
    },
    {
        setNumber: 3,
        weight: 100,
        reps: 20,
        completed: false
    }
];


// ==========================================
// TEST DATA FACTORY
// ==========================================

const createPerformanceSession = async (
    date: string,
    sets: IWorkoutSet[] = completedSets,
    status: WorkoutStatus = WorkoutStatus.COMPLETED,
    perSide: boolean = false
) => {

    const plan = await WorkoutPlan.findOne({ day: 1 });

    if (!plan) {
        throw new Error("Test workout plan not found");
    }

    const startedAt = new Date(date);

    const isCompleted =
        status === WorkoutStatus.COMPLETED;

    return WorkoutSession.create({
        userId,
        workoutPlanId: plan._id,
        split: plan.split,
        day: plan.day,
        status,

        exercises: [
            {
                exerciseSlug,
                trackingType: TrackingType.WEIGHT_REPS,
                perSide,
                skipped: false,
                sets
            }
        ],

        cardio: [
            {
                type: CardioType.TREADMILL,
                intensity: CardioIntensity.MODERATE,
                durationMinutes: 10,
                distance: 1
            },
            {
                type: CardioType.WALKING,
                intensity: CardioIntensity.LOW,
                durationMinutes: 5,
                distance: 0.5
            }
        ],

        startedAt,

        ...(isCompleted && {
            completedAt: new Date(
                startedAt.getTime() + 60 * 60 * 1000
            )
        })
    });
};


// ==========================================
// WORKOUT PERFORMANCE TESTS
// ==========================================

describe("Workout Performance API", () => {

    beforeEach(async () => {

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

    });


    // ==========================================
    // WORKOUT SUMMARY
    // ==========================================

    it("should calculate correct workout summary totals", async () => {

        const session = await createPerformanceSession(
            "2026-12-01T06:00:00Z"
        );

        const response = await client(app)
            .get(
                `/api/workout-history/${session._id}/summary`
            );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(response.body.data).toMatchObject({
            totalExercises: 1,
            totalExercisesPerformed: 1,
            totalSkippedExercises: 0,

            totalCompletedSets: 2,
            totalReps: 18,
            totalVolume: 850,

            totalCardioSegments: 2,
            totalCardioMinutes: 15,
            totalCardioDistance: 1.5,

            workoutDurationMinutes: 60
        });

    });


    // ==========================================
    // PER-SIDE CALCULATIONS
    // ==========================================

    it("should calculate volume and repetitions for both sides", async () => {

        const session = await createPerformanceSession(
            "2026-12-01T06:00:00Z",
            [
                {
                    setNumber: 1,
                    weight: 20,
                    reps: 10,
                    completed: true
                }
            ],
            WorkoutStatus.COMPLETED,
            true
        );

        const response = await client(app)
            .get(
                `/api/workout-history/${session._id}/summary`
            );

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            totalCompletedSets: 1,
            totalReps: 20,
            totalVolume: 400
        });

    });


    // ==========================================
    // INVALID WORKOUT SUMMARY
    // ==========================================

    it("should reject summary for an unfinished workout", async () => {

        const session = await createPerformanceSession(
            "2026-12-01T06:00:00Z",
            completedSets,
            WorkoutStatus.IN_PROGRESS
        );

        const response = await client(app)
            .get(
                `/api/workout-history/${session._id}/summary`
            );

        expect([400, 409]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });


    // ==========================================
    // NO PREVIOUS PERFORMANCE
    // ==========================================

    it("should return null when no previous performance exists", async () => {

        const response = await client(app)
            .get(`/api/exercises/${exerciseSlug}/previous`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeNull();

    });


    // ==========================================
    // PREVIOUS PERFORMANCE
    // ==========================================

    it("should return the latest completed exercise performance", async () => {

        await createPerformanceSession(
            "2026-12-01T06:00:00Z"
        );

        const latest = await createPerformanceSession(
            "2026-12-03T06:00:00Z"
        );

        // A newer active workout must be ignored
        await createPerformanceSession(
            "2026-12-04T06:00:00Z",
            completedSets,
            WorkoutStatus.IN_PROGRESS
        );

        const response = await client(app)
            .get(`/api/exercises/${exerciseSlug}/previous`);

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            sessionId: latest._id.toString(),
            exerciseSlug,
            totalSets: 2,
            totalReps: 18,
            totalVolume: 850,
            maxWeight: 50
        });

        // Incomplete sets must not be returned
        expect(response.body.data.sets)
            .toHaveLength(2);

    });


    // ==========================================
    // EMPTY PROGRESS
    // ==========================================

    it("should return empty exercise progress", async () => {

        const response = await client(app)
            .get(`/api/exercises/${exerciseSlug}/progress`);

        expect(response.status).toBe(200);

        expect(response.body.data.totalWorkouts)
            .toBe(0);

        expect(response.body.data.history)
            .toHaveLength(0);

    });


    // ==========================================
    // PROGRESS HISTORY AND PERSONAL RECORDS
    // ==========================================

    it("should calculate exercise progress and personal records", async () => {

        const older = await createPerformanceSession(
            "2026-12-01T06:00:00Z",
            [
                {
                    setNumber: 1,
                    weight: 40,
                    reps: 10,
                    completed: true
                }
            ]
        );

        const newer = await createPerformanceSession(
            "2026-12-05T06:00:00Z"
        );

        const response = await client(app)
            .get(`/api/exercises/${exerciseSlug}/progress`);

        expect(response.status).toBe(200);

        const progress = response.body.data;

        expect(progress.totalWorkouts).toBe(2);

        expect(progress.history).toHaveLength(2);

        // Oldest workout must appear first
        expect(progress.history[0]).toMatchObject({
            sessionId: older._id.toString(),
            totalSets: 1,
            totalReps: 10,
            totalVolume: 400,
            maxWeight: 40
        });

        expect(progress.history[1]).toMatchObject({
            sessionId: newer._id.toString(),
            totalSets: 2,
            totalReps: 18,
            totalVolume: 850,
            maxWeight: 50
        });

        expect(progress.personalRecords).toMatchObject({
            maxWeight: 50,
            maxVolume: 850
        });

    });


    // ==========================================
    // CANCELLED WORKOUTS
    // ==========================================

    it("should exclude cancelled workouts from exercise progress", async () => {

        await createPerformanceSession(
            "2026-12-01T06:00:00Z"
        );

        await createPerformanceSession(
            "2026-12-05T06:00:00Z",
            [
                {
                    setNumber: 1,
                    weight: 100,
                    reps: 15,
                    completed: true
                }
            ],
            WorkoutStatus.CANCELLED
        );

        const response = await client(app)
            .get(`/api/exercises/${exerciseSlug}/progress`);

        expect(response.status).toBe(200);

        expect(response.body.data.totalWorkouts)
            .toBe(1);

        expect(response.body.data.personalRecords.maxWeight)
            .toBe(50);

        expect(response.body.data.personalRecords.maxVolume)
            .toBe(850);

    });

});