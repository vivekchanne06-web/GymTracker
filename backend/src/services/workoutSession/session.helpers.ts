import { operation } from "../../utils/workoutOperation.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { isObjectIdOrHexString, Types } from "mongoose";

import {
    WorkoutStatus,
    WorkoutSetStatus,
    WorkoutSetType,
    type IWorkoutSessionExercise,
    type IWorkoutSet
} from "../../types/workoutSession.types.ts";
import { getExercisesBySlugs } from "../exercise.service.ts";

import type { IWorkoutDay } from "../../types/workoutPlan.types.ts";

import type {
    IWorkoutPlanSnapshot
} from "../../types/workoutSession.types.ts";


export const MAX_SETS_PER_EXERCISE = 30;
export const MAX_EXERCISES_PER_WORKOUT = 100;

export function createWorkoutSet(
    setNumber: number,
    setType = WorkoutSetType.WORKING,
    plannedSetNumber?: number
): IWorkoutSet {
    return {
        setId: new Types.ObjectId(),
        setNumber,
        plannedSetNumber,
        setType,
        status: WorkoutSetStatus.PENDING,
        completed: false,
        isWarmup: setType === WorkoutSetType.WARM_UP
    };
}

export const getOwnedSession = async (
    userId: string,
    sessionId: string,
    includeSetRequests = false
) => {
    if (!isObjectIdOrHexString(userId)) {
        throw new Error("Invalid user identity");
    }

    if (!isObjectIdOrHexString(sessionId)) {
        throw new Error("Invalid workout session ID");
    }

    const query = WorkoutSession.findOne({
        _id: sessionId,
        userId
    });
    if (operation.getStore()) query.select("+receipts");
    const session = await (includeSetRequests ? query.select("+setRequests") : query);

    if (!session) {
        throw new Error("Workout session not found");
    }

    return session;
};

export const getEditableSession = async (userId: string, sessionId: string, includeSetRequests = false) => {
    const session = includeSetRequests
        ? await getOwnedSession(userId, sessionId, true)
        : await getOwnedSession(userId, sessionId);

    if (session.status !== WorkoutStatus.IN_PROGRESS) {
        throw new Error("Only active workouts can be modified");
    }
    if (session.pausedAt) {
        throw new Error("Resume the workout before modifying it");
    }

    return session;
};

export function parseWorkoutVersion(value: unknown): number | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
        throw new Error("Invalid workout version");
    }
    return value;
}

export function assertWorkoutVersion(
    session: Awaited<ReturnType<typeof getOwnedSession>>, expectedVersion?: number
) {
    if (expectedVersion !== undefined && (session.__v ?? 0) !== expectedVersion) {
        throw new Error("Workout version conflict");
    }
}

export function getSessionExerciseIndex(
    exercises: IWorkoutSessionExercise[],
    reference: string | number
) {
    if (typeof reference === "string" && isObjectIdOrHexString(reference)) {
        const index = exercises.findIndex(exercise => exercise.exerciseId?.equals(reference));
        if (index < 0) throw new Error("Exercise not found");
        return index;
    }
    const exerciseIndex = typeof reference === "number" ? reference : /^\d+$/.test(reference) ? Number(reference) : NaN;
    if (!Number.isSafeInteger(exerciseIndex) || exerciseIndex < 0) {
        throw new Error("Invalid exercise index");
    }
    const exercise = exercises[exerciseIndex];
    if (!exercise) {
        throw new Error("Exercise not found");
    }
    return exerciseIndex;
}

export const getSessionExercise = (
    exercises: IWorkoutSessionExercise[], reference: string | number
) => {
    const exercise = exercises[getSessionExerciseIndex(exercises, reference)]!;

    if (exercise.skipped) {
        throw new Error("Exercise is skipped");
    }

    return exercise;
};

export async function buildPlannedWorkout(
    userId: string,
    day: IWorkoutDay
) {
    if (day.exercises.length > MAX_EXERCISES_PER_WORKOUT) throw new Error("Invalid workout exercise count");
    const slugs = [...new Set(
        day.exercises.flatMap(slot =>
            slot.options.map(option => option.exerciseSlug)
        )
    )];

    const catalog = slugs.length
        ? await getExercisesBySlugs(userId, slugs, true)
        : [];

    if (operation.getStore() && catalog.some(e => ("isArchived" in e && e.isArchived) || ("isActive" in e && e.isActive===false))) throw new Error("Workout version conflict");
    const exerciseMap = new Map(
        catalog.map(exercise => [exercise.slug, exercise])
    );

    const exerciseMetadata = slugs.map(slug => {
        const exercise = exerciseMap.get(slug);

        if (!exercise) {
            throw new Error("Exercise not found");
        }

        return {
            exerciseSlug: slug,
            exerciseName: exercise.name,
            trackingType: exercise.trackingType,
            exerciseType: exercise.exerciseType,
            primaryMuscles: exercise.primaryMuscles,
            secondaryMuscles: exercise.secondaryMuscles,
            equipment: exercise.equipment
        };
    });

    const planSnapshot: IWorkoutPlanSnapshot = {
        day,
        exerciseMetadata
    };

    const exercises: IWorkoutSessionExercise[] =
        day.exercises.map((slot, plannedSlotIndex) => {
            const warmupSets = slot.warmupSets ?? 0;
            const totalSets = slot.sets + warmupSets;

            if (
                !Number.isInteger(slot.sets) ||
                slot.sets < 1 ||
                !Number.isInteger(warmupSets) ||
                warmupSets < 0 ||
                totalSets > MAX_SETS_PER_EXERCISE
            ) {
                throw new Error("Invalid number of sets");
            }

            const option = slot.options[0];

            if (!option) {
                throw new Error("Invalid exercise options");
            }

            const exercise = exerciseMap.get(
                option.exerciseSlug
            );

            if (!exercise) {
                throw new Error("Exercise not found");
            }

            return {
                exerciseId: new Types.ObjectId(),
                exerciseSlug: option.exerciseSlug,
                exerciseName: exercise.name,
                slotName: slot.name,
                plannedSlotIndex,
                plannedExerciseSlug: option.exerciseSlug,
                plannedRestSeconds: option.restSeconds,
                trackingType: exercise.trackingType,
                exerciseType: exercise.exerciseType,
                primaryMuscles: exercise.primaryMuscles,
                secondaryMuscles: exercise.secondaryMuscles,
                equipment: exercise.equipment,
                perSide: option.perSide,
                skipped: false,

                sets: Array.from(
                    { length: totalSets },
                    (_, index) => createWorkoutSet(
                        index + 1,
                        index < warmupSets ? WorkoutSetType.WARM_UP : WorkoutSetType.WORKING,
                        index + 1
                    )
                )
            };
        });

    return {
        planSnapshot,
        exercises
    };
}
