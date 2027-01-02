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
import Profile from "../../models/profile.model.ts";
import BodyMeasurement from "../../models/bodyMeasurement.model.ts";

import {
    Gender,
    FitnessGoal
} from "../../types/profile.types.ts";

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
// DASHBOARD TESTS
// ==========================================

describe("Dashboard API", () => {

    beforeEach(async () => {

        vi.useFakeTimers({ toFake: ["Date"] });

        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // Helper to retrieve dashboard
    const getDashboard = async () => {

        const response = await client(app)
            .get("/api/dashboard");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        return response.body.data;

    };


    // Helper to start workout
    const startWorkout = async () => {

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect(response.status).toBe(200);

        return response.body.data;

    };


    // ==========================================
    // NEW USER DASHBOARD
    // ==========================================

    it("should return dashboard without personal data", async () => {

        const dashboard = await getDashboard();

        expect(dashboard.profile).toBeNull();

        expect(dashboard.activeWorkout).toBeNull();

        expect(dashboard.bodyComposition).toBeNull();

        expect(dashboard.bodyProgress).toBeNull();

        expect(dashboard.latestWorkoutSummary)
            .toBeNull();

        expect(dashboard.nextWorkoutPlan.day)
            .toBe(1);

    });


    // ==========================================
    // READY WORKOUT
    // ==========================================

    it("should enable start and skip actions on a training day", async () => {

        const dashboard = await getDashboard();

        expect(dashboard.today).toMatchObject({
            date: "2026-12-10",
            status: "Ready",
            canStartWorkout: true,
            canSkipWorkout: true,
            canResumeWorkout: false
        });

    });


    // ==========================================
    // ACTIVE WORKOUT
    // ==========================================

    it("should enable resume when an active workout exists", async () => {

        const session = await startWorkout();

        const dashboard = await getDashboard();

        expect(dashboard.today).toMatchObject({
            status: "In Progress",
            canStartWorkout: false,
            canSkipWorkout: false,
            canResumeWorkout: true
        });

        expect(dashboard.activeWorkout)
            .toMatchObject({
                _id: session._id,
                status: WorkoutStatus.IN_PROGRESS
            });

    });


    // ==========================================
    // COMPLETED WORKOUT
    // ==========================================

    it("should update dashboard after workout completion", async () => {

        const session = await startWorkout();

        const updated = await client(app)
            .patch(
                `/api/workouts/${session._id}/exercises/0/sets/1`
            )
            .send({
                weight: 45,
                reps: 10,
                completed: true
            });

        expect(updated.status).toBe(200);


        const finished = await client(app)
            .patch(`/api/workouts/${session._id}/finish`)
            .send({});

        expect(finished.status).toBe(200);


        const dashboard = await getDashboard();

        expect(dashboard.today).toMatchObject({
            status: "Completed",
            canStartWorkout: false,
            canSkipWorkout: false,
            canResumeWorkout: false
        });

        expect(dashboard.activeWorkout).toBeNull();

        expect(dashboard.nextWorkoutPlan.day)
            .toBe(2);

        expect(dashboard.attendance.completedDays)
            .toBe(1);

        expect(dashboard.latestWorkoutSummary)
            .toMatchObject({
                totalCompletedSets: 1,
                totalReps: 10,
                totalVolume: 450
            });

    });


    // ==========================================
    // SKIPPED WORKOUT
    // ==========================================

    it("should update dashboard after skipping a workout", async () => {

        const response = await client(app)
            .post("/api/workouts/skip")
            .send({
                reason: "Personal commitment"
            });

        expect(response.status).toBe(200);


        const dashboard = await getDashboard();

        expect(dashboard.today).toMatchObject({
            status: "Skipped",
            canStartWorkout: false,
            canSkipWorkout: false,
            canResumeWorkout: false
        });

        expect(dashboard.attendance.skippedDays)
            .toBe(1);

        expect(dashboard.nextWorkoutPlan.day)
            .toBe(1);

    });


    // ==========================================
    // SUNDAY REST DAY
    // ==========================================

    it("should disable workout actions on Sunday", async () => {
        await restOnSunday();

        vi.setSystemTime(
            new Date("2026-12-13T06:00:00Z")
        );

        const dashboard = await getDashboard();

        expect(dashboard.today).toMatchObject({
            status: "Rest Day",
            canStartWorkout: false,
            canSkipWorkout: false,
            canResumeWorkout: false
        });

    });


    // ==========================================
    // PERSONAL FITNESS ANALYTICS
    // ==========================================

    it("should include profile and body analytics", async () => {

        await Profile.create({
            userId,
            name: "Test User",
            dateOfBirth: new Date("2000-01-15"),
            gender: Gender.MALE,
            height: 175,
            fitnessGoals: [FitnessGoal.FAT_LOSS],
            targetWeight: 70,
            targetWaist: 30,
            trainingDaysPerWeek: 6
        });


        await BodyMeasurement.insertMany([
            {
                userId,
                date: new Date("2026-12-01"),
                weight: 75,
                waist: 32,
                bodyFatPercentage: 21
            },
            {
                userId,
                date: new Date("2026-12-08"),
                weight: 74,
                waist: 31,
                bodyFatPercentage: 20
            }
        ]);


        const dashboard = await getDashboard();

        expect(dashboard.profile).toMatchObject({
            name: "Test User",
            height: 175,
            targetWeight: 70
        });

        expect(dashboard.bodyComposition)
            .toMatchObject({
                weight: 74,
                bmi: 24.16,
                bodyFatPercentage: 20,
                fatMass: 14.8,
                leanBodyMass: 59.2
            });

        expect(dashboard.bodyProgress.weight)
            .toMatchObject({
                starting: 75,
                current: 74,
                lost: 1,
                remaining: 4
            });

        expect(dashboard.bodyProgress.waist)
            .toMatchObject({
                starting: 32,
                current: 31,
                lost: 1
            });

    });

});