import {
    beforeAll,
    afterAll,
    describe,
    it,
    expect
} from "vitest";

import mongoose from "mongoose";

import {
    MongoMemoryReplSet
} from "mongodb-memory-server";

import User from "../../models/user.model.ts";
import Profile from "../../models/profile.model.ts";
import Exercise from "../../models/exercise.model.ts";

import WorkoutPlan, {
    WorkoutProgram
} from "../../models/workoutPlan.model.ts";

import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    WorkoutStatus
} from "../../types/workoutSession.types.ts";

import {
    migrateWorkoutPrograms
} from "../../migrations/workoutPrograms.ts";

import {
    testExercises
} from "../fixtures/exercise.fixture.ts";

import {
    testWorkoutPlans
} from "../fixtures/workoutPlan.fixture.ts";


let mongo: MongoMemoryReplSet;

beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({
        replSet: {
            count: 1
        }
    });

    await mongoose.connect(
        mongo.getUri("gymtracker_v2_dev"),
        {
            autoIndex: false,
            autoCreate: false
        }
    );
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});


describe("Workout program migration", () => {
    it("preserves IDs, history, archived days and ownership", async () => {
        const owner = await User.create({
            googleId: "migration-owner",
            email: "owner@example.org",
            name: "Owner",
            emailVerifiedAt: new Date()
        });

        const other = await User.create({
            googleId: "migration-other",
            email: "other@example.org",
            name: "Other",
            emailVerifiedAt: new Date()
        });

        await Exercise.insertMany(testExercises);

        await Profile.create({
            userId: owner._id,
            preferences: {
                restDays: [0]
            }
        });

        const base = testWorkoutPlans[0]!;

        const first = await WorkoutPlan.create({
            ...base,
            userId: owner._id,
            day: 1
        });

        const second = await WorkoutPlan.create({
            ...base,
            userId: owner._id,
            day: 2,
            name: "Second workout"
        });

        const archived = await WorkoutPlan.create({
            ...base,
            userId: owner._id,
            day: 3,
            archived: true
        });

        const otherPlan = await WorkoutPlan.create({
            ...base,
            userId: other._id,
            day: 1
        });

        await WorkoutPlan.collection.createIndex(
            { userId: 1, day: 1 },
            {
                unique: true,
                name: "unique_user_workout_day"
            }
        );

        const workout = await WorkoutSession.create({
            userId: owner._id,
            workoutPlanId: second._id,
            split: second.split,
            day: 2,
            status: WorkoutStatus.COMPLETED,
            startedAt: new Date("2026-12-18T10:00:00Z"),
            completedAt: new Date("2026-12-18T11:00:00Z"),
            exercises: [],
            cardio: []
        });

        const originalWorkout =
            await WorkoutSession.collection.findOne({
                _id: workout._id
            });

        // Preview must not modify records.
        await migrateWorkoutPrograms(false);

        expect(
            await WorkoutPlan.countDocuments({
                schemaVersion: { $ne: 2 }
            })
        ).toBe(4);

        // Execute migration.
        await migrateWorkoutPrograms(true);

        const program = await WorkoutProgram.findOne({
            userId: owner._id,
            isArchived: false
        }).lean();

        expect(program).not.toBeNull();

        expect(
            program!.days.map(day => String(day._id))
        ).toEqual([
            String(first._id),
            String(second._id)
        ]);

        expect(String(program!._id))
            .toBe(String(first._id));

        const archivedProgram =
            await WorkoutProgram.findOne({
                userId: owner._id,
                isArchived: true
            }).lean();

        expect(
            String(archivedProgram!.days[0]!._id)
        ).toBe(String(archived._id));

        const otherProgram =
            await WorkoutProgram.findOne({
                userId: other._id
            }).lean();

        expect(
            String(otherProgram!.days[0]!._id)
        ).toBe(String(otherPlan._id));

        const profile = await Profile.findOne({
            userId: owner._id
        }).lean();

        expect(String(profile!.activeWorkoutPlanId))
            .toBe(String(program!._id));

        expect(profile!.preferences.restDays)
            .toEqual([0]);

        expect(
            await WorkoutSession.collection.findOne({
                _id: workout._id
            })
        ).toEqual(originalWorkout);

        expect(
            await WorkoutPlan.countDocuments({
                schemaVersion: { $ne: 2 }
            })
        ).toBe(0);

        // Repeated migrations must not duplicate programs.
        await migrateWorkoutPrograms(true);

        expect(
            await WorkoutProgram.countDocuments({
                schemaVersion: 2
            })
        ).toBe(3);

        const indexes =
            await WorkoutPlan.collection.indexes();

        const indexNames = indexes.map(
            index => index.name
        );

        expect(indexNames)
            .toContain("unique_user_legacy_workout_day");

        expect(indexNames)
            .toContain("user_workout_programs");

        expect(indexNames)
            .not.toContain("unique_user_workout_day");
    });
});