import { WorkoutLoadBasis, type IWorkoutSet, type IWorkoutSide } from "../types/workoutSession.types.ts";

export function getWorkoutSetTotals(set: IWorkoutSet, perSide: boolean) {
    const multiplier = perSide ? 2 : 1;
    const sides = [set.left, set.right].filter(side => side !== undefined);
    const factor = set.loadUnit === "lb" ? 0.45359237 : 1;
    const basis = set.loadBasis ?? (set.additionalWeight !== undefined ? WorkoutLoadBasis.ADDED : undefined);

    function loadKg(entry: IWorkoutSide) {
        if (basis === WorkoutLoadBasis.ASSISTANCE) return undefined;
        let load = entry.weight ?? (basis === WorkoutLoadBasis.ADDED ? set.additionalWeight : set.weight);
        if (load === undefined) return undefined;
        if (basis === WorkoutLoadBasis.DUMBBELL) {
            if (set.implementCount === undefined) return undefined;
            load *= set.implementCount;
        }
        if (basis === WorkoutLoadBasis.SIDE && !perSide) {
            if (set.equipmentWeight === undefined) return undefined;
            load = 2 * load + set.equipmentWeight;
        }
        return load * factor;
    }

    const entries = sides.length > 0 ? sides : [set];
    const repeats = sides.length > 0 ? 1 : multiplier;
    let reps = 0;
    let duration = 0;
    let volume = 0;
    let maxWeight: number | undefined;
    let maxReps = 0;
    let maxDuration = 0;

    for (const entry of entries) {
        reps += (entry.reps ?? 0) * repeats;
        duration += (entry.durationSeconds ?? 0) * repeats;
        maxReps = Math.max(maxReps, entry.reps ?? 0);
        maxDuration = Math.max(maxDuration, entry.durationSeconds ?? 0);
        const weight = loadKg(entry);
        if (weight !== undefined) {
            volume += weight * (entry.reps ?? 0) * repeats;
            maxWeight = Math.max(maxWeight ?? 0, weight);
        }
    }
    return { reps, duration, volume, maxWeight, maxReps, maxDuration };
}
