import { TrackingType } from "../../types/exercise.types.ts";

import type {
    IWorkoutSet
} from "../../types/workoutSession.types.ts";

import {
    getEditableSession,
    getSessionExercise,
    MAX_SETS_PER_EXERCISE
} from "./session.helpers.ts";


type WorkoutSetUpdate = Partial<
    Pick<IWorkoutSet,
        "weight" |
        "reps" |
        "durationSeconds" |
        "distance" |
        "resistance" |
        "completed"
    >
>;


// Update workout set
export const updateWorkoutSet = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number,
    setNumber: number,
    data: WorkoutSetUpdate
) => {
    const session = await getEditableSession(userId, sessionId);

    const exercise = getSessionExercise(
        session.exercises,
        exerciseIndex
    );

    const set = exercise.sets.find(
        item => item.setNumber === setNumber
    );

    if (!set) {
        throw new Error("Set not found");
    }

    // Update weight
    if (data.weight !== undefined) {
        if (!Number.isFinite(data.weight) || data.weight < 0) {
            throw new Error("Invalid weight");
        }

        set.weight = data.weight;
    }

    // Update repetitions
    if (data.reps !== undefined) {
        if (!Number.isInteger(data.reps) || data.reps < 0) {
            throw new Error("Invalid repetitions");
        }

        set.reps = data.reps;
    }

    // Update duration
    if (data.durationSeconds !== undefined) {
        if (
            !Number.isFinite(data.durationSeconds) ||
            data.durationSeconds < 0
        ) {
            throw new Error("Invalid duration");
        }

        set.durationSeconds = data.durationSeconds;
    }

    if (data.distance !== undefined) {
        if (!Number.isFinite(data.distance) || data.distance < 0) throw new Error("Invalid distance");
        set.distance = data.distance;
    }
    if (data.resistance !== undefined) {
        if (!Number.isFinite(data.resistance) || data.resistance < 0) throw new Error("Invalid resistance");
        set.resistance = data.resistance;
    }

    // Update completion status
    if (data.completed !== undefined) {
        if (typeof data.completed !== "boolean") {
            throw new Error("Invalid completion status");
        }

        set.completed = data.completed;
    }

    // Validate completed sets
    if (set.completed) {
        const requiresReps =
            exercise.trackingType === TrackingType.WEIGHT_REPS ||
            exercise.trackingType === TrackingType.REPS ||
            exercise.trackingType === TrackingType.RESISTANCE_REPS;

        const requiresDuration =
            exercise.trackingType === TrackingType.DURATION ||
            exercise.trackingType === TrackingType.WEIGHT_DURATION ||
            exercise.trackingType === TrackingType.DURATION_DISTANCE ||
            exercise.trackingType === TrackingType.DURATION_RESISTANCE;

        const requiresWeight =
            exercise.trackingType === TrackingType.WEIGHT_REPS ||
            exercise.trackingType === TrackingType.WEIGHT_DURATION;

        if (requiresReps && (!set.reps || set.reps < 1)) {
            throw new Error("Repetitions are required");
        }

        if (
            requiresDuration &&
            (!set.durationSeconds || set.durationSeconds <= 0)
        ) {
            throw new Error("Duration is required");
        }

        if (exercise.trackingType === TrackingType.DURATION_DISTANCE && (!set.distance || set.distance <= 0)) {
            throw new Error("Distance is required");
        }
        if ((exercise.trackingType === TrackingType.DURATION_RESISTANCE ||
            exercise.trackingType === TrackingType.RESISTANCE_REPS) && set.resistance === undefined) {
            throw new Error("Resistance is required");
        }
        if (requiresWeight && set.weight === undefined) {
            throw new Error("Weight is required");
        }
    }

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Add extra workout set
export const addWorkoutSet = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number
) => {
    const session = await getEditableSession(userId, sessionId);

    const exercise = getSessionExercise(
        session.exercises,
        exerciseIndex
    );

    // Prevent excessive set creation
    if (exercise.sets.length >= MAX_SETS_PER_EXERCISE) {
        throw new Error(
            `Invalid set count. Maximum ${MAX_SETS_PER_EXERCISE} sets allowed`
        );
    }

    exercise.sets.push({
        setNumber: exercise.sets.length + 1,
        completed: false
    });

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Remove workout set
export const removeWorkoutSet = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number,
    setNumber: number
) => {
    const session = await getEditableSession(userId, sessionId);

    const exercise = getSessionExercise(
        session.exercises,
        exerciseIndex
    );

    const setIndex = exercise.sets.findIndex(
        set => set.setNumber === setNumber
    );

    if (setIndex === -1) {
        throw new Error("Set not found");
    }

    exercise.sets.splice(setIndex, 1);

    // Renumber remaining sets
    exercise.sets.forEach((set, index) => {
        set.setNumber = index + 1;
    });

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};