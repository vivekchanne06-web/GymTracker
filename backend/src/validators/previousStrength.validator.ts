import { Equipment, ExerciseType, TrackingType, type IExercise } from "../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../types/workoutSession.types.ts";
import type { PreviousStrengthEntry } from "../types/profile.types.ts";
import { isLocalDate } from "../utils/workoutDate.ts";
import { getExercisesBySlugs } from "../services/exercise.service.ts";

export const MAX_PREVIOUS_STRENGTH_ENTRIES = 50;
export const previousStrengthBounds = {
    weight: [0, 3000], reps: [1, 10000], durationSeconds: [1, 86400],
    distanceKm: [0, 1000], resistance: [0, 10000],
} as const;
const metrics = Object.keys(previousStrengthBounds) as (keyof typeof previousStrengthBounds)[];
const inputKeys = ["exerciseSlug", "performedOn", "loadUnit", "loadBasis", ...metrics] as const;
const core: Record<TrackingType, readonly (typeof metrics[number])[]> = {
    [TrackingType.WEIGHT_REPS]: ["weight", "reps"],
    [TrackingType.REPS]: ["reps"],
    [TrackingType.DURATION]: ["durationSeconds"],
    [TrackingType.WEIGHT_DURATION]: ["weight", "durationSeconds"],
    [TrackingType.DURATION_DISTANCE]: ["durationSeconds", "distanceKm"],
    [TrackingType.DURATION_RESISTANCE]: ["durationSeconds", "resistance"],
    [TrackingType.RESISTANCE_REPS]: ["resistance", "reps"],
};
const invalid = () => new Error("Invalid previousStrengthEntries");

function readInput(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).some(k => !(inputKeys as readonly string[]).includes(k))) throw invalid();
    const entry = value as Record<string, unknown>;
    if (typeof entry.exerciseSlug !== "string" || !/^[a-z0-9][a-z0-9_-]{0,149}$/.test(entry.exerciseSlug)) throw invalid();
    return entry;
}

// No unit conversion or estimation: preserve exactly the reported observation.
// Load basis is explicit; equipment-specific numbers cannot be assumed comparable.
function parseEntry(entry: Record<string, unknown>, exercise: IExercise, today: string): PreviousStrengthEntry {
    const required = core[exercise.trackingType];
    if (!required) throw invalid();
    const bodyweight = exercise.equipment === Equipment.BODYWEIGHT || exercise.exerciseType === ExerciseType.CALISTHENICS;
    const optionalLoad = bodyweight && (exercise.trackingType === TrackingType.REPS || exercise.trackingType === TrackingType.DURATION);
    const allowed = new Set(required);
    if (optionalLoad) allowed.add("weight");
    const result: PreviousStrengthEntry = {
        exerciseSlug: exercise.slug, source: "self-reported",
        trackingType: exercise.trackingType, equipment: exercise.equipment,
        exerciseType: exercise.exerciseType, perSide: !!exercise.perSide,
    };
    for (const metric of metrics) {
        if (!Object.hasOwn(entry, metric)) {
            if (required.includes(metric)) throw invalid();
            continue;
        }
        const value = entry[metric];
        const [min, max] = previousStrengthBounds[metric];
        if (!allowed.has(metric) || typeof value !== "number" || !Number.isFinite(value) ||
            value < min || value > max ||
            (metric === "reps" && !Number.isInteger(value))) throw invalid();
        result[metric] = value;
    }
    if (result.weight !== undefined) {
        const { loadUnit, loadBasis } = entry;
        if (loadUnit !== "kg" && loadUnit !== "lb") throw invalid();
        const basis = Object.values(WorkoutLoadBasis).find(b => b === loadBasis);
        if (!basis ||
            (basis === WorkoutLoadBasis.DUMBBELL && exercise.equipment !== Equipment.DUMBBELL) ||
            (basis === WorkoutLoadBasis.SIDE && !exercise.perSide && exercise.equipment !== Equipment.BARBELL && exercise.equipment !== Equipment.EZ_BAR) ||
            (bodyweight && basis !== WorkoutLoadBasis.ADDED && basis !== WorkoutLoadBasis.ASSISTANCE) ||
            (!bodyweight && (basis === WorkoutLoadBasis.ADDED || basis === WorkoutLoadBasis.ASSISTANCE))) throw invalid();
        result.loadUnit = loadUnit;
        result.loadBasis = basis;
    } else if (Object.hasOwn(entry, "loadUnit") || Object.hasOwn(entry, "loadBasis")) throw invalid();
    if (Object.hasOwn(entry, "performedOn")) {
        if (!isLocalDate(entry.performedOn) || entry.performedOn > today) throw invalid();
        result.performedOn = entry.performedOn;
    }
    return result;
}

export async function validatePreviousStrengthEntries(userId: string, value: unknown, today: string): Promise<PreviousStrengthEntry[]> {
    if (!Array.isArray(value) || value.length > MAX_PREVIOUS_STRENGTH_ENTRIES) throw invalid();
    if (!value.length) return [];
    const entries = value.map(readInput);
    const slugs = entries.map(e => e.exerciseSlug as string);
    if (new Set(slugs).size !== slugs.length) throw invalid();
    const catalog = new Map((await getExercisesBySlugs(userId, slugs)).map(e => [e.slug, e]));
    return entries.map((entry, i) => {
        const exercise = catalog.get(slugs[i]);
        if (!exercise) throw invalid(); // same error for unknown, inactive or another user's private exercise
        return parseEntry(entry, exercise, today);
    });
}

// Recheck snapshots before using a profile reading: the owner may have edited a
// custom exercise, or the catalog may have changed. Ignore invalid legacy data.
export function compatiblePreviousStrength(entry: PreviousStrengthEntry, exercise: IExercise, today: string) {
    if (!entry || entry.source !== "self-reported" || entry.exerciseSlug !== exercise.slug ||
        entry.trackingType !== exercise.trackingType || entry.equipment !== exercise.equipment ||
        entry.exerciseType !== exercise.exerciseType || entry.perSide !== !!exercise.perSide) return null;
    try {
        const input = Object.fromEntries(inputKeys.filter(k => entry[k] !== undefined).map(k => [k, entry[k]]));
        return parseEntry(readInput(input), exercise, today);
    } catch { return null; }
}
