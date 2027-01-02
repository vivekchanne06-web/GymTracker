import { isReleaseDatabase } from "../config/production.ts";
import mongoose, {
    Types,
    type ClientSession
} from "mongoose";

import { pathToFileURL } from "node:url";

import connectDB from "../config/db.ts";

import User from "../models/user.model.ts";
import Profile from "../models/profile.model.ts";

import WorkoutPlan, {
    WorkoutProgram
} from "../models/workoutPlan.model.ts";

import WorkoutSession from "../models/workoutSession.model.ts";

import {
    WorkoutPlanSource,
    WorkoutScheduleMode,
    type IWorkoutPlan
} from "../types/workoutPlan.types.ts";

import {
    WorkoutStatus
} from "../types/workoutSession.types.ts";

import {
    getExercisesBySlugs
} from "../services/exercise.service.ts";


const ALLOWED_DATABASE = "gymtracker_v2_dev";

const legacyFilter = {
    schemaVersion: { $ne: 2 }
};

type LegacyPlan = IWorkoutPlan & {
    _id: Types.ObjectId;
    createdAt?: Date;
    updatedAt?: Date;
};


// ==================== DATABASE GUARD ====================

function verifyDatabase(readOnly = false) {
    const allowed = process.env.NODE_ENV === "production"
        ? readOnly && isReleaseDatabase(mongoose.connection.name)
        : mongoose.connection.name === ALLOWED_DATABASE;
    if (
        mongoose.connection.readyState !== 1 ||
        !allowed
    ) {
        throw new Error("Workout migration blocked: unexpected database");
    }
}


// ==================== PREPARE MIGRATION ====================

async function prepareMigration(session?: ClientSession) {
    verifyDatabase();

    const activeWorkout = await WorkoutSession.exists({
        status: WorkoutStatus.IN_PROGRESS
    }).session(session ?? null);

    if (activeWorkout) {
        throw new Error(
            "Complete or cancel active workouts before migration"
        );
    }

    const legacyPlans = await WorkoutPlan.find(legacyFilter)
        .sort({ userId: 1, day: 1, _id: 1 })
        .session(session ?? null)
        .lean<LegacyPlan[]>();

    const existingPrograms = await WorkoutProgram.find({
        schemaVersion: 2
    })
        .select("_id userId legacyDayIds")
        .session(session ?? null)
        .lean();

    const ownersWithPrograms = new Set(
        existingPrograms.map(program => String(program.userId))
    );

    const users = new Set(
        (
            await User.distinct("_id").session(session ?? null)
        ).map(String)
    );

    const planOwners = new Map<string, string>();

    const groups = new Map<string, LegacyPlan[]>();

    // Preserve existing V2 program references.
    for (const program of existingPrograms) {
        planOwners.set(
            String(program._id),
            String(program.userId)
        );

        for (const id of program.legacyDayIds ?? []) {
            planOwners.set(
                String(id),
                String(program.userId)
            );
        }
    }

    for (const plan of legacyPlans) {
        if (
            !(plan.userId instanceof Types.ObjectId) ||
            !users.has(String(plan.userId))
        ) {
            throw new Error("Invalid legacy workout plan owner");
        }

        const ownerId = String(plan.userId);

        if (ownersWithPrograms.has(ownerId)) {
            throw new Error(
                "Mixed legacy and V2 programs require manual review"
            );
        }

        if (
            !Number.isInteger(plan.day) ||
            plan.day < 1
        ) {
            throw new Error("Invalid legacy workout day");
        }

        planOwners.set(
            String(plan._id),
            ownerId
        );

        const key =
            `${ownerId}/${plan.archived === true}`;

        const group = groups.get(key) ?? [];

        group.push(plan);

        groups.set(key, group);
    }

    // Verify historical session ownership and relationships.
    const workouts = await WorkoutSession.find({})
        .select("userId workoutPlanId")
        .session(session ?? null)
        .lean();

    for (const workout of workouts) {
        if (!users.has(String(workout.userId))) {
            throw new Error("Invalid workout session owner");
        }

        // Freestyle sessions may have no workout plan.
        if (!workout.workoutPlanId) continue;

        if (
            planOwners.get(String(workout.workoutPlanId)) !==
            String(workout.userId)
        ) {
            throw new Error(
                "Invalid historical workout plan relationship"
            );
        }
    }

    const migrations = [];

    for (const plans of groups.values()) {
        const root = plans[0]!;

        const userId = root.userId;
        const isArchived = root.archived === true;

        const dayNumbers = new Set(
            plans.map(plan => plan.day)
        );

        if (dayNumbers.size !== plans.length) {
            throw new Error("Duplicate legacy workout days");
        }

        if (plans.length > 7) {
            throw new Error(
                "Legacy program exceeds seven workout days"
            );
        }

        const existingActiveProgram = await Profile.exists({
            userId,
            activeWorkoutPlanId: {
                $exists: true,
                $ne: null
            }
        }).session(session ?? null);

        if (existingActiveProgram) {
            throw new Error(
                "Existing active program requires manual review"
            );
        }

        // Validate existing exercise references.
        const slugs = new Set(
            plans.flatMap(plan =>
                plan.exercises.flatMap(slot =>
                    slot.options.map(
                        option => option.exerciseSlug
                    )
                )
            )
        );

        const availableExercises = await getExercisesBySlugs(
            String(userId),
            [...slugs],
            true
        );

        if (availableExercises.length !== slugs.size) {
            throw new Error(
                "Invalid legacy exercise reference"
            );
        }

        // Preserve all original workout day identifiers.
        const legacyDayIds = plans.map(plan => plan._id);

        const program = new WorkoutProgram({
            _id: root._id,
            userId,

            name: isArchived
                ? "Archived Legacy Workout Plan"
                : "My Workout Program",

            source: WorkoutPlanSource.MANUAL,

            days: plans.map(plan => ({
                _id: plan._id,
                name: plan.name,
                split: plan.split,
                muscleGroups: [],
                exercises: plan.exercises,
                cardio: plan.cardio
            })),

            schedule: {
                mode: WorkoutScheduleMode.ROTATION,
                weekdays: [],
                advanceOnSkip: false,
                paused: false
            },

            isDraft: false,
            isArchived,

            version: 0,
            schemaVersion: 2,
            legacyDayIds,

            createdAt: root.createdAt ?? new Date(),
            updatedAt: new Date()
        });

        await program.validate();

        migrations.push({
            rootId: root._id,
            userId,
            isArchived,
            legacyDayIds,
            program
        });
    }

    return {
        migrations,
        legacyCount: legacyPlans.length,
        existingProgramCount: existingPrograms.length,
        sessionCount: workouts.length
    };
}


// ==================== INDEX MIGRATION ====================

async function migrateIndexes() {
    verifyDatabase();

    // Create replacement indexes before removing the old index.
    await WorkoutPlan.createIndexes();
    await WorkoutProgram.createIndexes();

    const indexes = await WorkoutPlan.collection.indexes();

    if (
        !indexes.some(
            index =>
                index.name === "unique_user_legacy_workout_day"
        ) ||
        !indexes.some(
            index =>
                index.name === "user_workout_programs"
        )
    ) {
        throw new Error("Replacement index verification failed");
    }

    const oldIndex = indexes.find(
        index => index.name === "unique_user_workout_day"
    );

    if (!oldIndex) return;

    // Never remove an unexpected index.
    if (
        oldIndex.unique !== true ||
        Object.keys(oldIndex.key).length !== 2 ||
        oldIndex.key.userId !== 1 ||
        oldIndex.key.day !== 1 ||
        oldIndex.partialFilterExpression
    ) {
        throw new Error("Unexpected legacy index definition");
    }

    await WorkoutPlan.collection.dropIndex(
        "unique_user_workout_day"
    );

    console.log("Legacy workout index replaced");
}


// ==================== MIGRATION EXECUTION ====================

export async function migrateWorkoutPrograms(
    apply = false
) {
    verifyDatabase();

    const preview = await prepareMigration();

    console.table({
        legacyWorkoutDays: preview.legacyCount,

        programsToCreate:
            preview.migrations.length,

        activeProgramsToCreate:
            preview.migrations.filter(
                item => !item.isArchived
            ).length,

        archivedProgramsToCreate:
            preview.migrations.filter(
                item => item.isArchived
            ).length,

        existingPrograms:
            preview.existingProgramCount,

        preservedWorkoutSessions:
            preview.sessionCount
    });

    if (!apply) {
        console.log(
            "Dry run completed. No database changes made."
        );

        return;
    }

    await migrateIndexes();

    // Convert the records atomically.
    await mongoose.connection.transaction(async session => {
        const prepared = await prepareMigration(session);

        for (const migration of prepared.migrations) {
            const {
                rootId,
                userId,
                isArchived,
                legacyDayIds,
                program
            } = migration;

            // Convert the first legacy document into the program.
            const replacement =
                await WorkoutPlan.collection.replaceOne(
                    {
                        _id: rootId,
                        userId,
                        ...legacyFilter
                    },
                    program.toObject(),
                    { session }
                );

            if (replacement.matchedCount !== 1) {
                throw new Error(
                    "Legacy program replacement failed"
                );
            }

            // Remaining legacy IDs are now embedded in the program.
            const remainingIds = legacyDayIds.filter(
                id => String(id) !== String(rootId)
            );

            if (remainingIds.length > 0) {
                const removed =
                    await WorkoutPlan.collection.deleteMany(
                        {
                            _id: { $in: remainingIds },
                            userId,
                            ...legacyFilter
                        },
                        { session }
                    );

                if (
                    removed.deletedCount !== remainingIds.length
                ) {
                    throw new Error(
                        "Legacy workout day conversion failed"
                    );
                }
            }

            // Activate only the non-archived migrated program.
            if (!isArchived) {
                await Profile.updateOne(
                    {
                        userId,
                        activeWorkoutPlanId: null
                    },
                    {
                        $set: {
                            activeWorkoutPlanId: rootId
                        }
                    },
                    {
                        upsert: true,
                        runValidators: true,
                        setDefaultsOnInsert: true,
                        session
                    }
                );
            }
        }

        const remainingLegacyPlans =
            await WorkoutPlan.countDocuments(
                legacyFilter
            ).session(session);

        if (remainingLegacyPlans !== 0) {
            throw new Error(
                "Legacy workout plans remain after migration"
            );
        }

        const workoutSessionCount =
            await WorkoutSession.countDocuments()
                .session(session);

        if (
            workoutSessionCount !== prepared.sessionCount
        ) {
            throw new Error(
                "Workout session count changed during migration"
            );
        }

        const programCount =
            await WorkoutProgram.countDocuments({
                schemaVersion: 2
            }).session(session);

        if (
            programCount !==
            prepared.existingProgramCount +
            prepared.migrations.length
        ) {
            throw new Error(
                "Workout program count verification failed"
            );
        }
    });

    console.log(
        "Workout program migration completed successfully"
    );
}


export async function workoutProgramsReady() {
    // Read-only startup check. All migration writes retain the development-only guard.
    verifyDatabase(true);

    const legacyPlan = await WorkoutPlan.exists(
        legacyFilter
    );

    if (legacyPlan) {
        return false;
    }

    const indexes = await WorkoutPlan.collection.indexes();

    const names = new Set(
        indexes.map(index => index.name)
    );

    return (
        names.has("unique_user_legacy_workout_day") &&
        names.has("user_workout_programs") &&
        !names.has("unique_user_workout_day")
    );
}


// ==================== CLI ====================

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    try {
        await import("dotenv/config");

        const args = process.argv.slice(2);

        if (args.some(arg => arg !== "--apply")) {
            throw new Error("Unknown migration option");
        }

        const apply = args.includes("--apply");

        if (
            apply &&
            new URL(process.env.MONGO_URI ?? "").host !==
            process.env.MIGRATION_HOST
        ) {
            throw new Error(
                "Set MIGRATION_HOST to the verified V2 MongoDB host"
            );
        }

        await connectDB();

        await migrateWorkoutPrograms(apply);

    } catch (error) {
        console.error(
            "Workout migration stopped:",
            error instanceof mongoose.mongo.MongoError
                ? error.code
                : error instanceof Error &&
                  error.constructor === Error
                    ? error.message
                    : "Configuration or connection error"
        );

        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
}