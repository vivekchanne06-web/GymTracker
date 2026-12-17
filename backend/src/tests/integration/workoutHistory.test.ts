import {
    describe,
    it,
    expect,
    beforeEach,
    afterAll,
    vi
} from "vitest";

import { client, userId } from "../fixtures/session.fixture.ts";
import mongoose from "mongoose";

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


// ==========================================
// TEST DATA FACTORY
// ==========================================

const createHistorySession = async (
    day: number,
    date: string,
    status: WorkoutStatus = WorkoutStatus.COMPLETED
) => {

    const plan = await WorkoutPlan.findOne({ day });

    if (!plan) {
        throw new Error("Test workout plan not found");
    }

    const isCompleted =
        status === WorkoutStatus.COMPLETED;

    const startedAt = new Date(date);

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
                        weight: 45,
                        reps: 10,
                        completed: isCompleted
                    }
                ]
            }
        ],

        cardio: [],

        startedAt,

        ...(isCompleted && {
            completedAt: new Date(
                startedAt.getTime() + 60 * 60 * 1000
            )
        })
    });
};


// ==========================================
// WORKOUT HISTORY TESTS
// ==========================================

describe("Workout History API", () => {

    const historyPath = "/api/workout-history";


    beforeEach(async () => {

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

    });


    // Create five completed workouts
    const createCompletedHistory = async () => {

        for (let index = 0; index < 5; index++) {

            await createHistorySession(
                (index % 4) + 1,
                `2026-12-0${index + 1}T06:00:00Z`
            );

        }

    };


    // ==========================================
    // EMPTY HISTORY
    // ==========================================

    it("should return empty workout history", async () => {

        const response = await client(app)
            .get(historyPath);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(response.body.data.workouts)
            .toHaveLength(0);

        expect(response.body.data.pagination.total)
            .toBe(0);

    });


    // ==========================================
    // DEFAULT STATUS FILTER
    // ==========================================

    it("should return only completed workouts by default", async () => {

        await createHistorySession(
            1,
            "2026-12-01T06:00:00Z"
        );

        await createHistorySession(
            2,
            "2026-12-02T06:00:00Z",
            WorkoutStatus.SKIPPED
        );

        await createHistorySession(
            2,
            "2026-12-03T06:00:00Z",
            WorkoutStatus.CANCELLED
        );

        const response = await client(app)
            .get(historyPath);

        expect(response.status).toBe(200);

        expect(response.body.data.workouts)
            .toHaveLength(1);

        expect(response.body.data.workouts[0].status)
            .toBe(WorkoutStatus.COMPLETED);

    });


    // ==========================================
    // SORTING
    // ==========================================

    it("should return the latest workouts first", async () => {

        await createCompletedHistory();

        const response = await client(app)
            .get(historyPath);

        expect(response.status).toBe(200);

        const workouts = response.body.data.workouts;

        expect(workouts).toHaveLength(5);

        expect(
            workouts.map(
                (workout: { startedAt: string }) =>
                    workout.startedAt.slice(0, 10)
            )
        ).toEqual([
            "2026-12-05",
            "2026-12-04",
            "2026-12-03",
            "2026-12-02",
            "2026-12-01"
        ]);

    });


    // ==========================================
    // FIRST PAGE
    // ==========================================

    it("should return correct first-page pagination", async () => {

        await createCompletedHistory();

        const response = await client(app)
            .get(historyPath)
            .query({
                page: 1,
                limit: 2
            });

        expect(response.status).toBe(200);

        expect(response.body.data.workouts)
            .toHaveLength(2);

        expect(response.body.data.pagination)
            .toMatchObject({
                page: 1,
                limit: 2,
                total: 5,
                totalPages: 3,
                hasNextPage: true,
                hasPreviousPage: false
            });

    });


    // ==========================================
    // SECOND PAGE
    // ==========================================

    it("should return the correct records on the second page", async () => {

        await createCompletedHistory();

        const response = await client(app)
            .get(historyPath)
            .query({
                page: 2,
                limit: 2
            });

        expect(response.status).toBe(200);

        const workouts = response.body.data.workouts;

        expect(workouts).toHaveLength(2);

        expect(workouts[0].startedAt.slice(0, 10))
            .toBe("2026-12-03");

        expect(workouts[1].startedAt.slice(0, 10))
            .toBe("2026-12-02");

        expect(response.body.data.pagination)
            .toMatchObject({
                page: 2,
                totalPages: 3,
                hasNextPage: true,
                hasPreviousPage: true
            });

    });


    // ==========================================
    // LAST PAGE
    // ==========================================

    it("should correctly identify the last page", async () => {

        await createCompletedHistory();

        const response = await client(app)
            .get(historyPath)
            .query({
                page: 3,
                limit: 2
            });

        expect(response.status).toBe(200);

        expect(response.body.data.workouts)
            .toHaveLength(1);

        expect(response.body.data.pagination)
            .toMatchObject({
                page: 3,
                totalPages: 3,
                hasNextPage: false,
                hasPreviousPage: true
            });

    });


    // ==========================================
    // PAGE OUTSIDE AVAILABLE RECORDS
    // ==========================================

    it("should return empty records for an unavailable page", async () => {

        await createCompletedHistory();

        const response = await client(app)
            .get(historyPath)
            .query({
                page: 10,
                limit: 2
            });

        expect(response.status).toBe(200);

        expect(response.body.data.workouts)
            .toHaveLength(0);

        expect(response.body.data.pagination.total)
            .toBe(5);

    });


    // ==========================================
    // STATUS FILTERING
    // ==========================================

    it.each([
        WorkoutStatus.SKIPPED,
        WorkoutStatus.CANCELLED
    ])(
        "should filter workouts by %s status",
        async (status) => {

            await createHistorySession(
                1,
                "2026-12-01T06:00:00Z"
            );

            await createHistorySession(
                2,
                "2026-12-02T06:00:00Z",
                status
            );

            const response = await client(app)
                .get(historyPath)
                .query({ status });

            expect(response.status).toBe(200);

            expect(response.body.data.workouts)
                .toHaveLength(1);

            expect(response.body.data.workouts[0].status)
                .toBe(status);

        }
    );


    // ==========================================
    // INVALID PAGINATION
    // ==========================================

    it.each([
        { page: 0 },
        { page: -1 },
        { page: 1.5 },
        { limit: 0 },
        { limit: -5 },
        { limit: 2.5 },
        { limit: 51 }
    ])(
        "should reject invalid pagination %j",
        async (query) => {

            const response = await client(app)
                .get(historyPath)
                .query(query);

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);

        }
    );


    // ==========================================
    // INVALID STATUS
    // ==========================================

    it.each([
        "Invalid",
        WorkoutStatus.IN_PROGRESS
    ])(
        "should reject unsupported history status %s",
        async (status) => {

            const response = await client(app)
                .get(historyPath)
                .query({ status });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);

        }
    );


    // ==========================================
    // GET WORKOUT DETAILS
    // ==========================================

    it("should return workout details by ID", async () => {

        const session = await createHistorySession(
            1,
            "2026-12-01T06:00:00Z"
        );

        const response = await client(app)
            .get(`${historyPath}/${session._id}`);

        expect(response.status).toBe(200);

        expect(response.body.data._id)
            .toBe(session._id.toString());

        expect(response.body.data.status)
            .toBe(WorkoutStatus.COMPLETED);

        expect(response.body.data.exercises)
            .toHaveLength(1);

        expect(
            response.body.data.exercises[0].sets[0]
        ).toMatchObject({
            weight: 45,
            reps: 10,
            completed: true
        });

    });


    // ==========================================
    // WORKOUT NOT FOUND
    // ==========================================

    it("should return 404 for a nonexistent workout", async () => {

        const unknownId = new mongoose.Types.ObjectId();

        const response = await client(app)
            .get(`${historyPath}/${unknownId}`);

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    // ==========================================
    // INVALID MONGODB ID
    // ==========================================

    it("should return 400 for an invalid workout ID", async () => {

        const response = await client(app)
            .get(`${historyPath}/invalid-id`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });

});