import { getStrengthProfile } from "./analytics/performance.ts";
import { normalizeSet } from "../utils/analytics.ts";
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
        userId, status: { $in: [WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL] },

        exercises: {
            $elemMatch: {
                exerciseSlug: slug,
                sets: { $elemMatch: { completed: true, ...(workingOnly ? working : {}) } }
            }
        }
    })
        .select("exercises split startedAt __v").maxTimeMS(5000)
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
    // A single headline maximum is meaningful only within one load convention and setup.
    const contexts = new Set<string>();
    const sets = matching.map(({ set, exercise }, index) => {
        const totals = getWorkoutSetTotals(set, exercise.perSide);
        totalReps += totals.reps;
        totalVolume += totals.volume;
        const normalized = normalizeSet(exercise, set);
        if (totals.maxWeight !== undefined && normalized.comparable) {
            contexts.add(JSON.stringify([exercise.equipment, exercise.equipmentContextId, exercise.trackingType,
                exercise.perSide, normalized.basis, set.implementCount, set.band]));
            maxWeight = Math.max(maxWeight ?? 0, totals.maxWeight);
        }
        const { completed: _completed, status: _status, isWarmup: _isWarmup, ...actual } = set;
        return {
            ...actual,
            normalized,
            equipmentContextId:exercise.equipmentContextId,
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
        revision:session.__v,
        exerciseSlug: slug,
        split: session.split,
        performedAt: session.startedAt,

        totalSets: sets.length,
        totalReps,
        totalVolume,
        maxWeight: contexts.size === 1 ? maxWeight : null,

        sets
    };
};


// Get exercise progress history and personal records
export const getExerciseProgress = getStrengthProfile;
