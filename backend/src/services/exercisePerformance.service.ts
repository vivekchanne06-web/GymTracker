import WorkoutSession from "../models/workoutSession.model.ts";

import { getWorkoutSetTotals } from "../utils/workoutSetTotals.ts";
import { WorkoutSetType, WorkoutStatus } from "../types/workoutSession.types.ts";


// Get the most recent performance of a specific exercise
export const getPreviousExercisePerformance = async (
    userId: string, exerciseSlug: string, workingOnly = false
) => {
    const slug = exerciseSlug.trim().toLowerCase();

    const working = { $or: [
        { setType: WorkoutSetType.WORKING },
        { setType: { $exists: false }, isWarmup: { $ne: true } }
    ] };
    const session = await WorkoutSession.findOne({
        userId, status: workingOnly
            ? { $in: [WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL] }
            : WorkoutStatus.COMPLETED,

        exercises: {
            $elemMatch: {
                exerciseSlug: slug,
                sets: { $elemMatch: { completed: true, ...(workingOnly ? working : {}) } }
            }
        }
    })
        .sort({ completedAt: -1, startedAt: -1, _id: -1 })
        .lean();

    // Exercise has never been performed
    if (!session) {
        return null;
    }

    // Get all matching exercise entries
    const exercises = session.exercises.filter(
        exercise => exercise.exerciseSlug === slug
    );

    const matching = exercises.flatMap(exercise =>
        exercise.sets.filter(set => set.completed && (!workingOnly ||
            (set.setType === undefined ? !set.isWarmup : set.setType === WorkoutSetType.WORKING)))
            .map(set => ({ set, exercise }))
    );

    let totalReps = 0;
    let totalVolume = 0;
    let maxWeight: number | null = null;
    const sets = matching.map(({ set, exercise }, index) => {
        const totals = getWorkoutSetTotals(set, exercise.perSide);
        totalReps += totals.reps;
        totalVolume += totals.volume;
        if (totals.maxWeight !== undefined) maxWeight = Math.max(maxWeight ?? 0, totals.maxWeight);
        const { completed: _completed, status: _status, isWarmup: _isWarmup, ...actual } = set;
        return {
            ...actual,
            setNumber: index + 1,
            exerciseIndex: session.exercises.indexOf(exercise),
            exerciseId: exercise.exerciseId,
            trackingType: exercise.trackingType,
            equipment: exercise.equipment,
            perSide: exercise.perSide
        };
    });

    return {
        sessionId: session._id,
        exerciseSlug: slug,
        split: session.split,
        performedAt: session.startedAt,

        totalSets: sets.length,
        totalReps,
        totalVolume,
        maxWeight,

        sets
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

            for (const set of exercise.sets) {
                if (!set.completed) continue;
                totalSets++;
                const totals = getWorkoutSetTotals(set, exercise.perSide);
                totalReps += totals.reps;
                totalVolume += totals.volume;
                totalDurationSeconds += totals.duration;
                if (totals.maxWeight !== undefined) {
                    maxWeight = Math.max(maxWeight ?? 0, totals.maxWeight);
                    personalBestWeight = Math.max(personalBestWeight ?? 0, totals.maxWeight);
                }
                personalBestReps = Math.max(personalBestReps, totals.maxReps);
                personalBestDuration = Math.max(personalBestDuration, totals.maxDuration);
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
