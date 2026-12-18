import WorkoutSession from "../models/workoutSession.model.ts";

import { WorkoutStatus } from "../types/workoutSession.types.ts";


// Get the most recent performance of a specific exercise
export const getPreviousExercisePerformance = async (
    userId: string, exerciseSlug: string
) => {
    const slug = exerciseSlug.trim().toLowerCase();

    // Find the latest completed workout containing this exercise
    const session = await WorkoutSession.findOne({
        userId, status: WorkoutStatus.COMPLETED,

        exercises: {
            $elemMatch: {
                exerciseSlug: slug,
                "sets.completed": true
            }
        }
    })
        .sort({ completedAt: -1, startedAt: -1 })
        .lean();

    // Exercise has never been performed
    if (!session) {
        return null;
    }

    // Get all matching exercise entries
    const exercises = session.exercises.filter(
        exercise => exercise.exerciseSlug === slug
    );

    // Collect only completed sets
    const sets = exercises.flatMap(exercise =>
        exercise.sets
            .filter(set => set.completed)
            .map(set => ({
                weight: set.weight,
                reps: set.reps,
                durationSeconds: set.durationSeconds,
                distance: set.distance,
                resistance: set.resistance,
                perSide: exercise.perSide
            }))
    );

    // Calculate total repetitions
    const totalReps = sets.reduce(
        (total, set) =>
            total + (set.reps ?? 0) * (set.perSide ? 2 : 1),
        0
    );

    // Calculate total training volume
    const totalVolume = sets.reduce(
        (total, set) =>
            total +
            (set.weight ?? 0) *
            (set.reps ?? 0) *
            (set.perSide ? 2 : 1),
        0
    );

    // Get the highest recorded weight
    const recordedWeights = sets
        .map(set => set.weight)
        .filter(
            (weight): weight is number => weight !== undefined
        );

    const maxWeight = recordedWeights.length > 0
        ? Math.max(...recordedWeights)
        : null;

    return {
        sessionId: session._id,
        exerciseSlug: slug,
        split: session.split,
        performedAt: session.startedAt,

        totalSets: sets.length,
        totalReps,
        totalVolume,
        maxWeight,

        sets: sets.map((set, index) => ({
            setNumber: index + 1,
            ...set
        }))
    };
};


// Get exercise progress history and personal records
export const getExerciseProgress = async (
    userId: string, exerciseSlug: string
) => {
    const slug = exerciseSlug.trim().toLowerCase();

    // Find all completed workouts containing this exercise
    const sessions = await WorkoutSession.find({
        userId, status: WorkoutStatus.COMPLETED,

        exercises: {
            $elemMatch: {
                exerciseSlug: slug,
                "sets.completed": true
            }
        }
    })
        .select("split startedAt completedAt exercises")
        .sort({ startedAt: 1, _id: 1 })
        .lean();

    // Initialize personal records
    let personalBestWeight: number | null = null;
    let personalBestReps = 0;
    let personalBestVolume = 0;
    let personalBestDuration = 0;

    // Calculate performance for each workout
    const history = sessions.map(session => {

        const exercises = session.exercises.filter(
            exercise => exercise.exerciseSlug === slug
        );

        let totalSets = 0;
        let totalReps = 0;
        let totalVolume = 0;
        let totalDurationSeconds = 0;
        let maxWeight: number | null = null;

        for (const exercise of exercises) {

            // Account for unilateral exercises
            const multiplier = exercise.perSide ? 2 : 1;

            for (const set of exercise.sets) {

                // Ignore unfinished sets
                if (!set.completed) {
                    continue;
                }

                totalSets++;

                // Calculate repetitions
                totalReps +=
                    (set.reps ?? 0) * multiplier;

                // Calculate training volume
                totalVolume +=
                    (set.weight ?? 0) *
                    (set.reps ?? 0) *
                    multiplier;

                // Calculate exercise duration
                totalDurationSeconds +=
                    (set.durationSeconds ?? 0) * multiplier;

                // Track highest recorded weight
                if (set.weight !== undefined) {

                    maxWeight = Math.max(
                        maxWeight ?? 0,
                        set.weight
                    );

                    personalBestWeight = Math.max(
                        personalBestWeight ?? 0,
                        set.weight
                    );
                }

                // Track highest repetitions in a single set
                personalBestReps = Math.max(
                    personalBestReps,
                    set.reps ?? 0
                );

                // Track longest duration in a single set
                personalBestDuration = Math.max(
                    personalBestDuration,
                    set.durationSeconds ?? 0
                );
            }
        }

        // Track highest training volume in one workout
        personalBestVolume = Math.max(
            personalBestVolume,
            totalVolume
        );

        return {
            sessionId: session._id,
            date: session.startedAt,
            split: session.split,
            totalSets,
            totalReps,
            totalVolume,
            totalDurationSeconds,
            maxWeight
        };
    });

    // Return exercise history and personal records
    return {
        exerciseSlug: slug,

        totalWorkouts: history.length,

        personalRecords: {
            maxWeight: personalBestWeight,
            maxReps: personalBestReps,
            maxVolume: personalBestVolume,
            maxDurationSeconds: personalBestDuration
        },

        history
    };
};