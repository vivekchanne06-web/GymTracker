import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    WorkoutStatus,
    type IWorkoutSessionExercise
} from "../../types/workoutSession.types.ts";

export const MAX_SETS_PER_EXERCISE = 30;

export const getEditableSession = async (
    sessionId: string
) => {
    const session = await WorkoutSession.findById(sessionId);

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