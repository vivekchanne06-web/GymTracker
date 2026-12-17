import {
    describe,
    it,
    expect,
    beforeEach,
    beforeAll,
    afterEach,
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
// CONCURRENCY TESTS
// ==========================================

describe("Workout Concurrency", () => {

    // Ensure database indexes exist before testing
    beforeAll(async () => {

        await WorkoutSession.createIndexes();

    });


    beforeEach(async () => {

        vi.useFakeTimers({
            toFake: ["Date"]
        });

        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // Helper to start a workout
    const startWorkout = async (): Promise<string> => {

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        return response.body.data._id;

    };


    // ==========================================
    // SIMULTANEOUS WORKOUT CREATION
    // ==========================================

    it("should create only one active workout for simultaneous requests", async () => {

        // Send ten concurrent requests
        const responses = await Promise.all(

            Array.from(
                { length: 10 },
                () => client(app)
                    .post("/api/workouts/start")
                    .send({})
            )

        );


        // Verify every request succeeded
        for (const response of responses) {

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data._id).toBeDefined();

        }


        // Extract unique workout IDs
        const sessionIds = new Set(

            responses.map(
                response => response.body.data._id
            )

        );

        expect(sessionIds.size).toBe(1);


        // Verify the actual database state
        const activeCount =
            await WorkoutSession.countDocuments({
                status: WorkoutStatus.IN_PROGRESS
            });

        expect(activeCount).toBe(1);

        expect(await WorkoutSession.countDocuments())
            .toBe(1);

    });


    // ==========================================
    // DATABASE UNIQUE INDEX
    // ==========================================

    it("should reject duplicate active workouts at database level", async () => {

        const sessionId = await startWorkout();

        const existingSession =
            await WorkoutSession.findById(sessionId);

        if (!existingSession) {
            throw new Error("Test session not found");
        }


        // Attempt to bypass the service-level protection
        await expect(

            WorkoutSession.create({
                userId,
                workoutPlanId: existingSession.workoutPlanId,
                split: existingSession.split,
                day: existingSession.day,
                status: WorkoutStatus.IN_PROGRESS,
                exercises: existingSession.toObject().exercises,
                cardio: [],
                startedAt: new Date()
            })

        ).rejects.toMatchObject({
            code: 11000
        });


        expect(
            await WorkoutSession.countDocuments({
                status: WorkoutStatus.IN_PROGRESS
            })
        ).toBe(1);

    });


    // ==========================================
    // CONCURRENT SET UPDATES
    // ==========================================

    it("should preserve all successful concurrent set updates", async () => {

        const sessionId = await startWorkout();

        const updateData = [
            {
                setNumber: 1,
                weight: 45
            },
            {
                setNumber: 2,
                weight: 50
            },
            {
                setNumber: 3,
                weight: 55
            }
        ];


        // Update three different sets simultaneously
        const responses = await Promise.all(

            updateData.map(({ setNumber, weight }) =>

                client(app)
                    .patch(
                        `/api/workouts/${sessionId}/exercises/0/sets/${setNumber}`
                    )
                    .send({
                        weight,
                        reps: 10,
                        completed: true
                    })

            )

        );


        // Retrieve the final database state
        const savedSession =
            await WorkoutSession.findById(sessionId);

        if (!savedSession) {
            throw new Error("Saved workout not found");
        }

        let successfulUpdates = 0;


        for (let index = 0; index < responses.length; index++) {

            const response = responses[index];

            const expected = updateData[index];

            const savedSet =
                savedSession.exercises[0].sets[index];


            if (response.status === 200) {

                successfulUpdates++;

                expect(response.body.success).toBe(true);

                // Successful updates must remain saved
                expect(savedSet).toMatchObject({
                    setNumber: expected.setNumber,
                    weight: expected.weight,
                    reps: 10,
                    completed: true
                });

            } else {

                // Conflicting updates must be rejected
                expect(response.status).toBe(409);

                expect(response.body.success).toBe(false);

                expect(response.body.message).toBe(
                    "Workout data has changed. Refresh and try again."
                );

                expect(savedSet.completed).toBe(false);

            }

        }

        expect(successfulUpdates).toBeGreaterThan(0);

    });


    // ==========================================
    // OPTIMISTIC CONCURRENCY CONTROL
    // ==========================================

    it("should reject saving a stale workout document", async () => {

        const sessionId = await startWorkout();


        // Simulate two devices loading the same workout
        const deviceA =
            await WorkoutSession.findById(sessionId);

        const deviceB =
            await WorkoutSession.findById(sessionId);

        if (!deviceA || !deviceB) {
            throw new Error("Test workout not found");
        }


        // Device A completes its update first
        deviceA.notes = "Updated by device A";

        await deviceA.save();


        // Device B still contains an older document version
        deviceB.notes = "Updated by device B";


        // Mongoose should prevent the stale update
        await expect(deviceB.save())
            .rejects.toBeInstanceOf(
                mongoose.Error.VersionError
            );


        // Verify the first update remains saved
        const savedSession =
            await WorkoutSession.findById(sessionId);

        expect(savedSession?.notes)
            .toBe("Updated by device A");

    });

});