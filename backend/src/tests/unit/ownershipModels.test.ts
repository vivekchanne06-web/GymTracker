import { describe, it, expect } from "vitest";
import { Types, type Model } from "mongoose";

import CustomExercise from "../../models/customExercise.model.ts";
import Profile from "../../models/profile.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import BodyMeasurement from "../../models/bodyMeasurement.model.ts";

import { WorkoutStatus } from "../../types/workoutSession.types.ts";

const models: Model<any>[] = [
    Profile,
    WorkoutPlan,
    WorkoutSession,
    BodyMeasurement,
    CustomExercise
];

describe("User Ownership Models", () => {

    for (const model of models) {

        describe(model.modelName, () => {

            it("requires user ownership", async () => {
                const document = new model();

                await expect(document.validate()).rejects.toMatchObject({
                    errors: {
                        userId: expect.anything()
                    }
                });
            });

            it("accepts a valid user ObjectId", async () => {
                const userId = new Types.ObjectId();
                const document = new model({ userId });

                expect(document.userId.toString())
                    .toBe(userId.toString());

                await expect(
                    document.validate(["userId"])
                ).resolves.toBeUndefined();
            });

            it("rejects an invalid user ObjectId", async () => {
                const document = new model({
                    userId: "invalid-user-id"
                });

                await expect(document.validate()).rejects.toMatchObject({
                    errors: {
                        userId: expect.anything()
                    }
                });
            });

            it("defines immutable ownership", () => {
                expect(
                    model.schema.path("userId").options.immutable
                ).toBe(true);
            });

            it("references the User model", () => {
                expect(
                    model.schema.path("userId").options.ref
                ).toBe("User");
            });
        });
    }

    it("allows only one profile per user", () => {
        expect(
            Profile.schema.path("userId").options.unique
        ).toBe(true);
    });

    it("defines a unique legacy workout day per user", () => {
    expect(WorkoutPlan.schema.indexes()).toContainEqual([
        { userId: 1, day: 1 },
        expect.objectContaining({
            unique: true,
            name: "unique_user_legacy_workout_day",
            partialFilterExpression: {
                day: { $type: "number" }
            }
        })
    ]);
});

    it("removes global workout plan uniqueness", () => {
        expect(
            WorkoutPlan.schema.path("day").options.unique
        ).not.toBe(true);

        expect(
            WorkoutPlan.schema.path("split").options.unique
        ).not.toBe(true);
    });

    it("defines one active workout per user", () => {
        expect(WorkoutSession.schema.indexes()).toContainEqual([
            { userId: 1 },
            expect.objectContaining({
                unique: true,
                partialFilterExpression: {
                    status: WorkoutStatus.IN_PROGRESS
                },
                name: "unique_user_active_workout"
            })
        ]);
    });

    it("removes the global active workout index", () => {
        const indexes = WorkoutSession.schema.indexes();

        expect(
            indexes.some(
                ([, options]) =>
                    options.name === "unique_active_workout"
            )
        ).toBe(false);
    });

    it("defines user-specific workout history index", () => {
        expect(WorkoutSession.schema.indexes()).toContainEqual([
            { userId: 1, startedAt: -1 },
            expect.objectContaining({
                name: "user_workout_history"
            })
        ]);
    });

    it("defines user-specific workout status index", () => {
        expect(WorkoutSession.schema.indexes()).toContainEqual([
            { userId: 1, status: 1, completedAt: -1 },
            expect.objectContaining({
                name: "user_workout_status_history"
            })
        ]);
    });

    it("defines user-specific body measurement index", () => {
        expect(BodyMeasurement.schema.indexes()).toContainEqual([
            { userId: 1, date: -1 },
            expect.objectContaining({
                name: "user_body_measurement_history"
            })
        ]);
    });
});