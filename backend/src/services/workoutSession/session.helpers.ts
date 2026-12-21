import WorkoutSession from "../../models/workoutSession.model.ts";
import { isObjectIdOrHexString } from "mongoose";

import {
    WorkoutStatus,
    type IWorkoutSessionExercise
} from "../../types/workoutSession.types.ts";
import { getExercisesBySlugs } from "../exercise.service.ts";

import type { IWorkoutDay } from "../../types/workoutPlan.types.ts";

import type {
    IWorkoutPlanSnapshot
} from "../../types/workoutSession.types.ts";


export const MAX_SETS_PER_EXERCISE = 30;

export const getEditableSession = async (
    userId: string,
    sessionId: string
) => {
    if (!isObjectIdOrHexString(userId)) {
        throw new Error("Invalid user identity");
    }

    if (!isObjectIdOrHexString(sessionId)) {
        throw new Error("Invalid workout session ID");
    }

    const session = await WorkoutSession.findOne({
        _id: sessionId,
        userId
    });

    if (!session) {
        throw new Error("Workout session not found");
    }

    if (session.status !== WorkoutStatus.IN_PROGRESS) {
        throw new Error("Only active workouts can be modified");
    }

    return session;
};

export const getSessionExercise = (
    exercises: IWorkoutSessionExercise[],
    exerciseIndex: number
) => {
    if (!Number.isInteger(exerciseIndex) || exerciseIndex < 0) {
        throw new Error("Invalid exercise index");
    }

    const exercise = exercises[exerciseIndex];

    if (!exercise) {
        throw new Error("Exercise not found");
    }

    if (exercise.skipped) {
        throw new Error("Exercise is skipped");
    }

    return exercise;
};

export async function buildPlannedWorkout(
    userId: string,
    day: IWorkoutDay
) {
    const slugs = [...new Set(
        day.exercises.flatMap(slot =>
            slot.options.map(option => option.exerciseSlug)
        )
    )];

    const catalog = slugs.length
        ? await getExercisesBySlugs(userId, slugs, true)
        : [];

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
            trackingType: exercise.trackingType
        };
    });

    const planSnapshot: IWorkoutPlanSnapshot = {
        day,
        exerciseMetadata
    };

    const exercises: IWorkoutSessionExercise[] =
        day.exercises.map(slot => {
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
                exerciseSlug: option.exerciseSlug,
                exerciseName: exercise.name,
                slotName: slot.name,
                trackingType: exercise.trackingType,
                perSide: option.perSide,
                skipped: false,

                sets: Array.from(
                    { length: totalSets },
                    (_, index) => ({
                        setNumber: index + 1,
                        completed: false,
                        isWarmup: index < warmupSets
                    })
                )
            };
        });

    return {
        planSnapshot,
        exercises
    };
}