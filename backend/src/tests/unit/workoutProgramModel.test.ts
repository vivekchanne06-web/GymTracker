import { describe, it, expect } from "vitest";
import mongoose, { Types } from "mongoose";

import { workoutProgramSchema } from "../../models/workoutPlan.model.ts";
import { MuscleGroup } from "../../types/exercise.types.ts";

import {
    WorkoutScheduleMode,
    type IWorkoutProgram
} from "../../types/workoutPlan.types.ts";

const WorkoutProgram = mongoose.model<IWorkoutProgram>(
    "WorkoutProgramSchemaTest",
    workoutProgramSchema
);

const createDay = (name = "Push") => ({
    _id: new Types.ObjectId(),
    name,
    muscleGroups: [MuscleGroup.CHEST],
    exercises: [
        {
            name: "Bench Press",
            sets: 3,
            options: [
                {
                    exerciseSlug: "barbell-bench-press",
                    minReps: 8,
                    maxReps: 12,
                    restSeconds: 90,
                    perSide: false
                }
            ]
        }
    ]
});

const createProgram = (
    overrides: Partial<IWorkoutProgram> = {}
) =>
    new WorkoutProgram({
        userId: new Types.ObjectId(),
        name: "My Workout Program",
        days: [createDay()],
        isDraft: false,
        ...overrides
    });

describe("Workout Program Model", () => {

    it.each([1, 4, 7, 8])(
        "supports a program with %i workout days",
        async count => {
            const program = createProgram({
                days: Array.from(
                    { length: count },
                    (_, index) => createDay(`Day ${index + 1}`)
                )
            });

            await expect(program.validate())
                .resolves.toBeUndefined();
        }
    );

    it("allows empty draft programs", async () => {
        const program = createProgram({
            days: [],
            isDraft: true
        });

        await expect(program.validate())
            .resolves.toBeUndefined();
    });

    it("rejects empty non-draft programs", async () => {
        const program = createProgram({ days: [] });

        await expect(program.validate()).rejects.toMatchObject({
            errors: {
                days: expect.anything()
            }
        });
    });

    it("rejects duplicate workout day IDs", async () => {
        const day = createDay();

        const program = createProgram({
            days: [day, day]
        });

        await expect(program.validate()).rejects.toMatchObject({
            errors: {
                days: expect.anything()
            }
        });
    });

    it("accepts valid fixed weekly scheduling", async () => {
        const day = createDay();

        const program = createProgram({
            days: [day],
            schedule: {
                mode: WorkoutScheduleMode.FIXED_WEEKLY,
                weekdays: [
                    {
                        weekday: 1,
                        workoutDayId: day._id
                    }
                ],
                advanceOnSkip: false,
                paused: false
            }
        });

        await expect(program.validate())
            .resolves.toBeUndefined();
    });

    it("rejects nonexistent workout day references", async () => {
        const program = createProgram({
            schedule: {
                mode: WorkoutScheduleMode.FIXED_WEEKLY,
                weekdays: [
                    {
                        weekday: 1,
                        workoutDayId: new Types.ObjectId()
                    }
                ],
                advanceOnSkip: false,
                paused: false
            }
        });

        await expect(program.validate()).rejects.toMatchObject({
            errors: {
                "schedule.weekdays": expect.anything()
            }
        });
    });

    it("rejects duplicate weekday assignments", async () => {
        const day = createDay();

        const program = createProgram({
            days: [day],
            schedule: {
                mode: WorkoutScheduleMode.FIXED_WEEKLY,
                weekdays: [
                    {
                        weekday: 1,
                        workoutDayId: day._id
                    },
                    {
                        weekday: 1,
                        workoutDayId: day._id
                    }
                ],
                advanceOnSkip: false,
                paused: false
            }
        });

        await expect(program.validate()).rejects.toMatchObject({
            errors: {
                "schedule.weekdays": expect.anything()
            }
        });
    });

    it("requires user ownership", async () => {
        const program = createProgram({
            userId: undefined
        });

        await expect(program.validate()).rejects.toMatchObject({
            errors: {
                userId: expect.anything()
            }
        });
    });
});