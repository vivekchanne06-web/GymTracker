import { workoutTime } from "../utils/workoutOperation.ts";
import { Equipment, ExerciseType, TrackingType } from "../types/exercise.types.ts";
import {
    WorkoutLoadBasis, WorkoutSetStatus, WorkoutSetType, type IWorkoutSessionExercise, type IWorkoutSet, type IWorkoutSide
} from "../types/workoutSession.types.ts";
import { cardioNumericMetrics, validateCalorieReport } from "./cardio.validator.ts";

const numericMetrics = [
    "weight", "reps", "durationSeconds", "bodyweight", "additionalWeight",
    "assistanceWeight", "assistanceLevel", ...cardioNumericMetrics
] as const;

type NumericMetric = typeof numericMetrics[number];
type Metric = NumericMetric | "band" | "calorieSource";
type ExerciseTracking = Pick<IWorkoutSessionExercise, "trackingType" | "exerciseType" | "equipment" | "perSide">;

const coreMetrics: Record<TrackingType, readonly NumericMetric[]> = {
    [TrackingType.WEIGHT_REPS]: ["weight", "reps"],
    [TrackingType.REPS]: ["reps"],
    [TrackingType.DURATION]: ["durationSeconds"],
    [TrackingType.WEIGHT_DURATION]: ["weight", "durationSeconds"],
    [TrackingType.DURATION_DISTANCE]: ["durationSeconds", "distance"],
    [TrackingType.DURATION_RESISTANCE]: ["durationSeconds", "resistance"],
    [TrackingType.RESISTANCE_REPS]: ["resistance", "reps"]
};

const extraFields: readonly Metric[] = ["band", "calorieSource"];
const effortFields = ["rpe", "rir", "actualRestSeconds"] as const;
const writableFields = new Set<string>([
    ...numericMetrics, ...extraFields, ...effortFields, "completed", "status", "setType", "notes",
    "loadUnit", "loadBasis", "implementCount", "equipmentWeight", "left", "right"
]);

function allowedMetrics(exercise: ExerciseTracking, core: readonly NumericMetric[]) {
    const fields = new Set<Metric>(core);
    const { trackingType, exerciseType, equipment } = exercise;
    const calisthenics = exerciseType === ExerciseType.CALISTHENICS;
    const mobility = exerciseType === ExerciseType.MOBILITY;
    const cardio = exerciseType === ExerciseType.CARDIO ||
        trackingType === TrackingType.DURATION_DISTANCE || trackingType === TrackingType.DURATION_RESISTANCE;

    if (calisthenics || mobility) {
        fields.add("durationSeconds");
        fields.add("reps");
    }
    if (!cardio && !mobility && (calisthenics || equipment === Equipment.BODYWEIGHT)) {
        fields.add("bodyweight");
        fields.add("additionalWeight");
        fields.add("assistanceWeight");
        fields.add("assistanceLevel");
    }
    if (trackingType === TrackingType.RESISTANCE_REPS) {
        fields.add("band");
        fields.add("assistanceWeight");
        fields.add("assistanceLevel");
    }
    if (cardio && core.includes("durationSeconds")) {
        for (const field of cardioNumericMetrics) fields.add(field);
        fields.add("calorieSource");
    }
    return fields;
}

function updateSetDetails(set: IWorkoutSet, patch: Record<string, unknown>) {
    if (patch.setType !== undefined) {
        const setType = Object.values(WorkoutSetType).find(type => type === patch.setType);
        if (!setType) throw new Error("Invalid set type");
        set.setType = setType;
        set.isWarmup = setType === WorkoutSetType.WARM_UP;
    }

    if (patch.notes !== undefined) {
        const notes = patch.notes;
        if (notes !== null && (typeof notes !== "string" || notes.length > 2000)) {
            throw new Error("Invalid set notes");
        }
        set.notes = notes?.trim() || undefined;
    }

    const { status, completed } = patch;
    if (completed !== undefined && typeof completed !== "boolean") {
        throw new Error("Invalid completion status");
    }
    if (status === undefined && completed === undefined) return;

    let nextStatus = set.status ?? WorkoutSetStatus.PENDING;
    if (status !== undefined) {
        const validated = Object.values(WorkoutSetStatus).find(value => value === status);
        if (!validated) throw new Error("Invalid set status");
        nextStatus = validated;
        if (completed !== undefined && completed !== (nextStatus === WorkoutSetStatus.COMPLETED)) {
            throw new Error("Invalid set status and completion combination");
        }
    } else if (completed) {
        nextStatus = WorkoutSetStatus.COMPLETED;
    } else if (set.completed) {
        nextStatus = WorkoutSetStatus.PENDING;
    }

    const wasCompleted = set.completed;
    set.status = nextStatus;
    set.completed = nextStatus === WorkoutSetStatus.COMPLETED;
    if (set.completed && !wasCompleted) set.completedAt = workoutTime();
    if (!set.completed) set.completedAt = undefined;
}

function isNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

function readSide(value: unknown, allowed: Set<Metric>): IWorkoutSide | undefined {
    if (value === null) return undefined;
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid side metrics");
    const fields = Object.entries(value);
    if (!fields.length) throw new Error("Invalid side metrics");
    const side: IWorkoutSide = {};
    for (const [field, amount] of fields) {
        if ((field !== "weight" && field !== "reps" && field !== "durationSeconds") ||
            !allowed.has(field) || !isNumber(amount) || (field === "reps" && !Number.isSafeInteger(amount))) {
            throw new Error("Invalid side metrics");
        }
        side[field] = amount;
    }
    return side;
}

function updateLoad(set: IWorkoutSet, patch: Record<string, unknown>, exercise: ExerciseTracking, allowed: Set<Metric>) {
    for (const side of ["left", "right"] as const) {
        if (patch[side] !== undefined) {
            if (patch[side] !== null && !exercise.perSide) throw new Error("Invalid side metrics for this exercise");
            set[side] = readSide(patch[side], allowed);
        }
    }
    if (patch.loadBasis !== undefined) {
        const basis = Object.values(WorkoutLoadBasis).find(value => value === patch.loadBasis);
        if (!basis && patch.loadBasis !== null) throw new Error("Invalid load basis");
        set.loadBasis = basis;
    }
    if (patch.loadUnit !== undefined) {
        const unit = patch.loadUnit;
        if (unit !== null && unit !== "kg" && unit !== "lb") throw new Error("Invalid load unit");
        set.loadUnit = unit ?? undefined;
    }
    if (patch.implementCount !== undefined) {
        const count = patch.implementCount;
        if (count !== null && count !== 1 && count !== 2) throw new Error("Invalid implement count");
        set.implementCount = count ?? undefined;
    }
    if (patch.equipmentWeight !== undefined) {
        const weight = patch.equipmentWeight;
        if (weight !== null && !isNumber(weight)) throw new Error("Invalid equipment weight");
        set.equipmentWeight = weight ?? undefined;
    }

    const basis = set.loadBasis;
    if (basis === WorkoutLoadBasis.SIDE && exercise.equipment === Equipment.SMITH && exercise.perSide)
        throw new Error("Use the Smith total for unilateral movements");
    if ((basis === WorkoutLoadBasis.ADDED && !allowed.has("additionalWeight")) ||
        (basis === WorkoutLoadBasis.ASSISTANCE && !allowed.has("assistanceWeight")) ||
        (basis === WorkoutLoadBasis.DUMBBELL && exercise.equipment && exercise.equipment !== Equipment.DUMBBELL)) {
        throw new Error("Invalid load basis for this exercise");
    }
    if ((basis || set.loadUnit) && !allowed.has("weight") &&
        !allowed.has("additionalWeight") && !allowed.has("assistanceWeight")) {
        throw new Error("Invalid load metadata for this tracking mode");
    }
    if (set.implementCount !== undefined && basis !== WorkoutLoadBasis.DUMBBELL) {
        throw new Error("Invalid implement count for this load basis");
    }
    if (set.equipmentWeight !== undefined && (basis !== WorkoutLoadBasis.SIDE || exercise.perSide)) {
        throw new Error("Invalid equipment weight for this load basis");
    }
    if (basis === WorkoutLoadBasis.DUMBBELL && set.implementCount === undefined) {
        throw new Error("Invalid per-dumbbell load without an implement count");
    }
    if ((set.additionalWeight !== undefined && basis && basis !== WorkoutLoadBasis.ADDED) ||
        (set.assistanceWeight !== undefined && basis && basis !== WorkoutLoadBasis.ASSISTANCE)) {
        throw new Error("Invalid load basis for the recorded weight");
    }
    if ((set.left || set.right) && (set.reps !== undefined || set.durationSeconds !== undefined)) {
        throw new Error("Invalid mix of combined and side-specific performance");
    }
    if ([set.left?.weight, set.right?.weight].some(value => value !== undefined) &&
        (set.weight !== undefined || !basis || basis === WorkoutLoadBasis.ADDED || basis === WorkoutLoadBasis.ASSISTANCE)) {
        throw new Error("Invalid side-specific weight");
    }
}

export function updateWorkoutSetFields(
    set: IWorkoutSet, exercise: ExerciseTracking, patch: Record<string, unknown>
) {
    const keys = Object.keys(patch);
    if (!keys.length || keys.some(key => !writableFields.has(key))) {
        throw new Error("Invalid workout set fields");
    }

    const core = coreMetrics[exercise.trackingType];
    const allowed = allowedMetrics(exercise, core);
    for (const field of [...numericMetrics, ...extraFields]) {
        if (patch[field] !== undefined && patch[field] !== null && !allowed.has(field)) {
            throw new Error(`Invalid ${field} for this tracking mode`);
        }
    }

    for (const field of [...numericMetrics, ...effortFields]) {
        const value = patch[field];
        if (value === undefined) continue;
        if (value === null) {
            set[field] = undefined;
            continue;
        }
        if (!isNumber(value) ||
            ((field === "reps" || field === "rir") && !Number.isSafeInteger(value)) ||
            (field === "bodyweight" && value === 0) || (field === "rpe" && value > 10)) {
            throw new Error(`Invalid ${field}`);
        }
        set[field] = value;
    }
    if (patch.band !== undefined) {
        const band = patch.band;
        if (band !== null && (typeof band !== "string" || !band.trim() || band.trim().length > 80)) {
            throw new Error("Invalid resistance band");
        }
        set.band = band?.trim();
    }

    const calorieSource = patch.calorieSource === undefined ? set.calorieSource : patch.calorieSource ?? undefined;
    validateCalorieReport(set.calories, calorieSource);
    if (patch.calorieSource !== undefined) set.calorieSource = calorieSource;

    updateLoad(set, patch, exercise, allowed);
    const loads = [set.weight, set.additionalWeight, set.assistanceWeight]
        .filter(value => value != null);
    if (loads.length > 1) throw new Error("Invalid combination of weight, additional weight and assistance weight");

    updateSetDetails(set, patch);
    if (!set.completed) return;

    const sides = [set.left, set.right].filter(side => side !== undefined);
    const entries = sides.length ? sides : [set];
    if (core.includes("reps") && entries.some(entry => !entry.reps)) throw new Error("Repetitions are required");
    if (core.includes("durationSeconds") && entries.some(entry => !entry.durationSeconds)) {
        throw new Error("Duration is required");
    }
    if (core.includes("distance") && !(set.distance && set.distance > 0)) throw new Error("Distance is required");
    if (core.includes("weight") && loads.length === 0 &&
        (!sides.length || sides.some(side => side.weight == null))) throw new Error("Weight is required");
    if (core.includes("resistance") && set.resistance == null &&
        (exercise.trackingType !== TrackingType.RESISTANCE_REPS ||
            (!set.band && set.assistanceWeight == null && set.assistanceLevel == null))) {
        throw new Error("Resistance is required");
    }
}
