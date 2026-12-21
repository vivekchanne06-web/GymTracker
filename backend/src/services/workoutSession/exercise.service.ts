import { getExerciseBySlug } from "../exercise.service.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";

import type {
    IWorkoutSessionExercise
} from "../../types/workoutSession.types.ts";

import {
    getEditableSession,
    getSessionExercise,
    MAX_SETS_PER_EXERCISE
} from "./session.helpers.ts";


// Replace exercise
export const replaceExercise = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number,
    newExerciseSlug: string
) => {
    const session = await getEditableSession(
        userId,
        sessionId
    );

    const currentExercise = getSessionExercise(
        session.exercises,
        exerciseIndex
    );

    const slug = newExerciseSlug.trim().toLowerCase();

    if (currentExercise.exerciseSlug === slug) {
        return session.toObject();
    }

    const snapshot = session.planSnapshot;

    // Prefer the immutable session snapshot.
    // Fall back to legacy plans for older sessions.
    const plan = snapshot
        ? snapshot.day
        : session.workoutPlanId
            ? await WorkoutPlan.findOne({
                _id: session.workoutPlanId,
                userId,
                schemaVersion: { $ne: 2 }
            }).lean()
            : null;

    if (!plan) {
        throw new Error("Workout plan not found");
    }

    const slot = plan.exercises.find(
        item => item.name === currentExercise.slotName
    );

    if (!slot) {
        throw new Error("Exercise slot not found");
    }

    const selectedOption = slot.options.find(
        option => option.exerciseSlug === slug
    );

    if (!selectedOption) {
        throw new Error("Invalid exercise alternative");
    }

    // Resolve the exercise using historical snapshot metadata.
    const catalogExercise = snapshot
        ? null
        : await getExerciseBySlug(userId, slug, true);

    const metadata = snapshot
        ? snapshot.exerciseMetadata.find(
            exercise => exercise.exerciseSlug === slug
        )
        : catalogExercise
            ? {
                exerciseSlug: catalogExercise.slug,
                exerciseName: catalogExercise.name,
                trackingType: catalogExercise.trackingType
            }
            : null;

    if (!metadata) {
        throw new Error("Exercise not found");
    }

    const completedSets = currentExercise.sets.filter(
        set => set.completed
    );

    const remainingSets = currentExercise.sets.filter(
        set => !set.completed
    );

    if (remainingSets.length === 0) {
        throw new Error(
            "Add an unfinished set before replacing"
        );
    }

    const replacement: IWorkoutSessionExercise = {
        exerciseSlug: metadata.exerciseSlug,
        exerciseName: metadata.exerciseName,
        slotName: slot.name,
        trackingType: metadata.trackingType,
        perSide: selectedOption.perSide,
        skipped: false,

        sets: remainingSets.map((set, index) => ({
            setNumber: index + 1,
            completed: false,
            isWarmup: set.isWarmup
        }))
    };

    if (completedSets.length > 0) {

        currentExercise.sets = completedSets;

        currentExercise.sets.forEach((set, index) => {
            set.setNumber = index + 1;
        });

        session.exercises.splice(
            exerciseIndex + 1,
            0,
            replacement
        );

    } else {

        session.exercises.splice(
            exerciseIndex,
            1,
            replacement
        );
    }

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Add extra exercise
export const addExercise = async (
    userId: string,
    sessionId: string,
    exerciseSlug: string,
    sets: number = 3,
    perSide?: boolean
) => {
    const session = await getEditableSession(userId, sessionId);

    if (
        !Number.isInteger(sets) ||
        sets < 1 ||
        sets > MAX_SETS_PER_EXERCISE
    ) {
        throw new Error(
            `Invalid number of sets. Allowed range: 1-${MAX_SETS_PER_EXERCISE}`
        );
    }

    const exercise = await getExerciseBySlug(userId, exerciseSlug);

    if (!exercise) {
        throw new Error("Exercise not found");
    }

    const newExercise: IWorkoutSessionExercise = {
        exerciseSlug: exercise.slug,
        exerciseName: exercise.name,
        trackingType: exercise.trackingType,
        perSide: perSide ?? exercise.perSide ?? false,
        skipped: false,

        sets: Array.from(
            { length: sets },
            (_, index) => ({
                setNumber: index + 1,
                completed: false
            })
        )
    };

    session.exercises.push(newExercise);

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Skip exercise
export const skipExercise = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number
) => {
    const session = await getEditableSession(userId, sessionId);

    const exercise = getSessionExercise(
        session.exercises,
        exerciseIndex
    );

    exercise.skipped = true;

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Restore skipped exercise
export const unskipExercise = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number
) => {
    const session = await getEditableSession(userId, sessionId);

    if (!Number.isInteger(exerciseIndex) || exerciseIndex < 0) {
        throw new Error("Invalid exercise index");
    }

    const exercise = session.exercises[exerciseIndex];

    if (!exercise) {
        throw new Error("Exercise not found");
    }

    exercise.skipped = false;

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Remove extra exercise
export const removeExercise = async (
    userId: string,
    sessionId: string,
    exerciseIndex: number
) => {
    const session = await getEditableSession(userId, sessionId);

    if (!Number.isInteger(exerciseIndex) || exerciseIndex < 0) {
        throw new Error("Invalid exercise index");
    }

    const exercise = session.exercises[exerciseIndex];

    if (!exercise) {
        throw new Error("Exercise not found");
    }

    if (exercise.slotName) {
        throw new Error(
            "Preloaded exercises cannot be removed. Skip them instead."
        );
    }

    if (exercise.sets.some(set => set.completed)) {
        throw new Error(
            "Cannot remove an exercise with completed sets"
        );
    }

    session.exercises.splice(exerciseIndex, 1);

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};


// Reorder exercises
export const reorderExercises = async (
    userId: string,
    sessionId: string,
    fromIndex: number,
    toIndex: number
) => {
    const session = await getEditableSession(userId, sessionId);

    const exercises = session.exercises;

    if (
        !Number.isInteger(fromIndex) ||
        !Number.isInteger(toIndex) ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= exercises.length ||
        toIndex >= exercises.length
    ) {
        throw new Error("Invalid exercise index");
    }

    if (fromIndex === toIndex) {
        return session.toObject();
    }

    const [exercise] = exercises.splice(fromIndex, 1);

    if (!exercise) {
        throw new Error("Exercise not found");
    }

    exercises.splice(toIndex, 0, exercise);

    session.markModified("exercises");

    await session.save();

    return session.toObject();
};