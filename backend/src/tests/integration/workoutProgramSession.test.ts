import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi
} from "vitest";

import { client } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";

import {
    WorkoutScheduleMode,
    CardioType,
    CardioIntensity
} from "../../types/workoutPlan.types.ts";

import {
    WorkoutStatus,
    WorkoutSkipAction
} from "../../types/workoutSession.types.ts";

import {
    testWorkoutExercises
} from "../fixtures/workoutExercise.fixture.ts";

import "../setup.ts";

const { default: app } = await import("../../app.ts");

const programPath = "/api/workout-plans/programs";
const workoutPath = "/api/workouts";

async function createActiveProgram() {
    const api = client(app);

    const response = await api
        .post(programPath)
        .send({
            name: "Rotation Program",

            days: [
                {
                    name: "Chest",
                    muscleGroups: ["Chest"],

                    exercises: [
                        {
                            name: "Bench Press",
                            sets: 2,
                            warmupSets: 1,

                            options: [
                                {
                                    exerciseSlug: "barbell-bench-press",
                                    minReps: 8,
                                    maxReps: 12,
                                    restSeconds: 90
                                },
                                {
                                    exerciseSlug: "dumbbell-bench-press",
                                    minReps: 8,
                                    maxReps: 12,
                                    restSeconds: 60
                                }
                            ]
                        }
                    ]
                },

                {
                    name: "Back",
                    muscleGroups: ["Back"],

                    exercises: [
                        {
                            name: "Lat Pulldown",
                            sets: 2,

                            options: [
                                {
                                    exerciseSlug: "lat-pulldown",
                                    minReps: 8,
                                    maxReps: 12,
                                    restSeconds: 90
                                }
                            ]
                        }
                    ]
                }
            ],

            schedule: {
                mode: WorkoutScheduleMode.ROTATION,
                weekdays: [],
                advanceOnSkip: false,
                paused: false
            },

            isDraft: false
        })
        .expect(201);

    const program = response.body.data;

    await api
        .post(`${programPath}/${program._id}/activate`)
        .expect(200);

    return program;
}


describe("V2 Workout Program Sessions", () => {
    beforeEach(async () => {
        await Exercise.insertMany(testWorkoutExercises);

        vi.useFakeTimers({
            toFake: ["Date"]
        });

        vi.setSystemTime(
            new Date("2026-01-05T06:00:00Z")
        );

        await client(app)
            .patch("/api/preferences")
            .send({
                timezone: "Asia/Kolkata",
                restDays: []
            })
            .expect(200);
    });

    afterEach(() => {
        vi.useRealTimers();
    });


    it("starts a scheduled workout with a snapshot and advances after completion", async () => {
        const api = client(app);
        const program = await createActiveProgram();

        const response = await api
            .post(`${workoutPath}/start`)
            .expect(200);

        const session = response.body.data;

        expect(session.workoutPlanId)
            .toBe(program._id);

        expect(session.workoutDayId)
            .toBe(program.days[0]._id);

        expect(session.planVersion)
            .toBe(program.version);

        expect(session.localDate)
            .toBe("2026-01-05");

        expect(session.timezone)
            .toBe("Asia/Kolkata");

        expect(session.planSnapshot.day._id)
            .toBe(program.days[0]._id);

        expect(session.exercises[0].sets)
            .toHaveLength(3);

        expect(session.exercises[0].sets[0].isWarmup)
            .toBe(true);

        const replaced = await api
            .patch(
                `${workoutPath}/${session._id}/exercises/0/replace`
            )
            .send({
                newExerciseSlug: "dumbbell-bench-press"
            })
            .expect(200);

        expect(replaced.body.data.exercises[0].exerciseSlug)
            .toBe("dumbbell-bench-press");

        await api
            .patch(
                `${workoutPath}/${session._id}/exercises/0/sets/2`
            )
            .send({
                weight: 20,
                reps: 10,
                completed: true
            })
            .expect(200);

        await api
            .patch(`${workoutPath}/${session._id}/finish`)
            .send({})
            .expect(200);

        vi.setSystemTime(
            new Date("2026-01-06T06:00:00Z")
        );

        const next = await api
            .post(`${workoutPath}/start`)
            .expect(200);

        expect(next.body.data.workoutDayId)
            .toBe(program.days[1]._id);
    });


    it.each([
        [false, 0],
        [true, 1]
    ])(
        "handles skip rotation advancement: %s",
        async (advanceRotation, expectedDayIndex) => {
            const api = client(app);

            const program = await createActiveProgram();

            const skipped = await api
                .post(`${workoutPath}/skip`)
                .send({
                    reason: "Unavailable",
                    action: WorkoutSkipAction.SKIP,
                    advanceRotation
                })
                .expect(200);

            expect(skipped.body.data.status)
                .toBe(WorkoutStatus.SKIPPED);

            expect(skipped.body.data.advancesRotation)
                .toBe(advanceRotation);

            vi.setSystemTime(
                new Date("2026-01-06T06:00:00Z")
            );

            const started = await api
                .post(`${workoutPath}/start`)
                .expect(200);

            expect(started.body.data.workoutDayId)
                .toBe(program.days[expectedDayIndex]!._id);
        }
    );


    it("reschedules a workout without advancing rotation", async () => {
        const api = client(app);
        const program = await createActiveProgram();

        const skipped = await api
            .post(`${workoutPath}/skip`)
            .send({
                action: WorkoutSkipAction.RESCHEDULE,
                rescheduledTo: "2026-01-07"
            })
            .expect(200);

        expect(skipped.body.data.rescheduledTo)
            .toBe("2026-01-07");

        expect(skipped.body.data.advancesRotation)
            .toBe(false);

        vi.setSystemTime(
            new Date("2026-01-06T06:00:00Z")
        );

        await api
            .post(`${workoutPath}/start`)
            .expect(409);

        vi.setSystemTime(
            new Date("2026-01-07T06:00:00Z")
        );

        const started = await api
            .post(`${workoutPath}/start`)
            .expect(200);

        expect(started.body.data.workoutDayId)
            .toBe(program.days[0]._id);
    });


    it("supports freestyle cardio-only workouts", async () => {
        const api = client(app);

        const response = await api
            .post(`${workoutPath}/start`)
            .send({
                freestyle: true
            })
            .expect(200);

        const session = response.body.data;

        expect(session.workoutPlanId).toBeFalsy();
        expect(session.planName).toBe("Freestyle");
        expect(session.exercises).toEqual([]);

        await api
            .post(`${workoutPath}/${session._id}/cardio`)
            .send({
                type: CardioType.WALKING,
                intensity: CardioIntensity.MODERATE,
                durationMinutes: 15
            })
            .expect(200);

        const finished = await api
            .patch(`${workoutPath}/${session._id}/finish`)
            .send({})
            .expect(200);

        expect(finished.body.data.status)
            .toBe(WorkoutStatus.COMPLETED);
    });
});