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
// ATTENDANCE CALENDAR
// ==========================================

describe("Workout Calendar API", () => {

    beforeEach(async () => {
        await restOnSunday();

        vi.useFakeTimers({ toFake: ["Date"] });

        // Thursday in India
        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // ==========================================
    // REUSABLE TEST HELPERS
    // ==========================================

    const startWorkout = async (): Promise<string> => {

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect(response.status).toBe(200);

        return response.body.data._id;

    };


    const finishWorkout = async (sessionId: string) => {

        const updated = await client(app)
            .patch(
                `/api/workouts/${sessionId}/exercises/0/sets/1`
            )
            .send({
                weight: 45,
                reps: 10,
                completed: true
            });

        expect(updated.status).toBe(200);

        const finished = await client(app)
            .patch(`/api/workouts/${sessionId}/finish`)
            .send({});

        expect(finished.status).toBe(200);

    };


    const getTodayStatus = async () => {

        const response = await client(app)
            .get("/api/calendar/today");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        return response.body.data;

    };


    // ==========================================
    // READY
    // ==========================================

    it("should mark a normal training day as ready", async () => {

        const today = await getTodayStatus();

        expect(today.date).toBe("2026-12-10");

        expect(today.status).toBe("Ready");

    });


    // ==========================================
    // IN PROGRESS
    // ==========================================

    it("should mark an active workout as in progress", async () => {

        await startWorkout();

        const today = await getTodayStatus();

        expect(today.status).toBe("In Progress");

    });


    // ==========================================
    // COMPLETED
    // ==========================================

    it("should mark a finished workout as completed", async () => {

        const sessionId = await startWorkout();

        await finishWorkout(sessionId);

        const today = await getTodayStatus();

        expect(today.status).toBe("Completed");

    });


    // ==========================================
    // SKIPPED
    // ==========================================

    it("should mark a manually skipped workout as skipped", async () => {

        const response = await client(app)
            .post("/api/workouts/skip")
            .send({
                reason: "Personal commitment"
            });

        expect(response.status).toBe(200);

        const today = await getTodayStatus();

        expect(today.status).toBe("Skipped");

    });


    // ==========================================
    // CANCELLED
    // ==========================================

    it("should allow restarting after cancelling today's workout", async () => {

        const sessionId = await startWorkout();

        const response = await client(app)
            .patch(`/api/workouts/${sessionId}/cancel`)
            .send({});

        expect(response.status).toBe(200);

        const today = await getTodayStatus();

        expect(today.status).toBe("Ready");

    });


    // ==========================================
    // SUNDAY REST DAY
    // ==========================================

    it("should mark Sunday as a rest day", async () => {

        vi.setSystemTime(
            new Date("2026-12-13T06:00:00Z")
        );

        const today = await getTodayStatus();

        expect(today.status).toBe("Rest Day");

    });


    // ==========================================
    // INDIAN TIMEZONE
    // ==========================================

    it("should calculate today's date using Indian timezone", async () => {

        // December 9, 7 PM UTC
        // December 10, 12:30 AM IST

        vi.setSystemTime(
            new Date("2026-12-09T19:00:00Z")
        );

        const today = await getTodayStatus();

        expect(today.date).toBe("2026-12-10");

    });


    it("should recognize Sunday according to Indian timezone", async () => {

        // Saturday 6:29 PM UTC
        // Saturday 11:59 PM IST

        vi.setSystemTime(
            new Date("2026-12-12T18:29:00Z")
        );

        const saturday = await getTodayStatus();

        expect(saturday.date).toBe("2026-12-12");
        expect(saturday.status).toBe("Ready");


        // Saturday 6:30 PM UTC
        // Sunday 12:00 AM IST

        vi.setSystemTime(
            new Date("2026-12-12T18:30:00Z")
        );

        const sunday = await getTodayStatus();

        expect(sunday.date).toBe("2026-12-13");
        expect(sunday.status).toBe("Rest Day");

    });


    // ==========================================
    // ATTENDANCE HISTORY
    // ==========================================

    it("should correctly classify historical attendance", async () => {

        // Start tracking on Saturday, December 5

        vi.setSystemTime(
            new Date("2026-12-05T06:00:00Z")
        );

        const sessionId = await startWorkout();

        await finishWorkout(sessionId);


        // Move forward to Thursday, December 10

        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

        const response = await client(app)
            .get("/api/calendar");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const calendar = response.body.data;

        expect(Array.isArray(calendar)).toBe(true);

        expect(calendar).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    date: "2026-12-05",
                    status: "Completed"
                }),
                expect.objectContaining({
                    date: "2026-12-06",
                    status: "Rest Day"
                }),
                expect.objectContaining({
                    date: "2026-12-07",
                    status: "Automatically Skipped"
                }),
                expect.objectContaining({
                    date: "2026-12-08",
                    status: "Automatically Skipped"
                }),
                expect.objectContaining({
                    date: "2026-12-09",
                    status: "Automatically Skipped"
                }),
                expect.objectContaining({
                    date: "2026-12-10",
                    status: "Ready"
                })
            ])
        );

        // Dates before tracking started must not
        // be counted as automatically skipped.

        const incorrectlySkippedDays = calendar.filter(
            (day: { date: string; status: string }) =>
                day.date < "2026-12-05" &&
                day.status === "Automatically Skipped"
        );

        expect(incorrectlySkippedDays).toHaveLength(0);

    });

});