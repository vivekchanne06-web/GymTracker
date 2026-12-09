import WorkoutSession from "../models/workoutSession.model.ts";

import { WorkoutStatus } from "../types/workoutSession.types.ts";


// Get statistics for a completed workout
export const getWorkoutSummary = async (sessionId: string) => {

    const session = await WorkoutSession.findById(sessionId).lean();

    if (!session) {
        throw new Error("Workout session not found");
    }

    if (session.status !== WorkoutStatus.COMPLETED) {
        throw new Error("Workout is not completed");
    }

    let totalExercisesPerformed = 0;
    let totalCompletedSets = 0;
    let totalReps = 0;
    let totalVolume = 0;
    let totalExerciseDurationSeconds = 0;

    // Calculate exercise statistics
    for (const exercise of session.exercises) {

        const completedSets = exercise.sets.filter(
            set => set.completed
        );

        if (completedSets.length > 0) {
            totalExercisesPerformed++;
        }

        // Account for unilateral exercises
        const multiplier = exercise.perSide ? 2 : 1;

        for (const set of completedSets) {

            totalCompletedSets++;

            totalReps += (set.reps ?? 0) * multiplier;

            totalVolume +=
                (set.weight ?? 0) *
                (set.reps ?? 0) *
                multiplier;

            totalExerciseDurationSeconds +=
                (set.durationSeconds ?? 0) * multiplier;
        }
    }

    // Calculate total cardio duration
    const totalCardioMinutes = session.cardio.reduce(
        (total, cardio) => total + cardio.durationMinutes,
        0
    );

    // Calculate recorded cardio distance
    const totalCardioDistance = session.cardio.reduce(
        (total, cardio) => total + (cardio.distance ?? 0),
        0
    );

    // Calculate elapsed workout duration
    const workoutDurationMinutes = session.completedAt
        ? Math.round(
            (
                session.completedAt.getTime() -
                session.startedAt.getTime()
            ) / 60000
        )
        : 0;

    return {
        sessionId: session._id,
        split: session.split,
        day: session.day,
        status: session.status,

        startedAt: session.startedAt,
        completedAt: session.completedAt,

        workoutDurationMinutes,

        totalExercises: session.exercises.length,
        totalExercisesPerformed,

        totalSkippedExercises: session.exercises.filter(
            exercise => exercise.skipped
        ).length,

        totalCompletedSets,
        totalReps,
        totalVolume,
        totalExerciseDurationSeconds,

        totalCardioSegments: session.cardio.length,
        totalCardioMinutes,
        totalCardioDistance,

        notes: session.notes
    };
};