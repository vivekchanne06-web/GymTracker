import { Equipment, ExerciseType, TrackingType, type IExercise } from "../types/exercise.types.ts";
import type { IPlannedLoadProgression } from "../types/workoutPlan.types.ts";
import { WorkoutLoadBasis as Basis } from "../types/workoutSession.types.ts";

// A data-quality bound, not a clinical or recommended exercise load. The
// progression policy independently checks the relative change and evidence.
const physical = (v: unknown): v is number => typeof v === "number" &&
    Number.isFinite(v) && v >= 0.000001 && v <= 10_000 && Math.abs(v * 1e6 - Math.round(v * 1e6)) < 1e-5;
const supportedBases = [Basis.TOTAL, Basis.DUMBBELL, Basis.SIDE, Basis.ADDED] as const;

export function parsePlannedLoadProgression(value: unknown): IPlannedLoadProgression | undefined {
    if (value == null) return undefined;
    const invalid = () => { throw new Error("Invalid equipment load progression configuration"); };
    if (typeof value !== "object" || Array.isArray(value)) return invalid();
    const v = value as Record<string, unknown>;
    const required = ["equipmentContextId", "unit", "basis", "increment", "maxLoad"];
    if (!required.every(k => Object.hasOwn(v, k)) ||
        Object.keys(v).some(k => !required.includes(k) && k !== "implementCount")) return invalid();
    const basis = supportedBases.find(b => b === v.basis);
    if (typeof v.equipmentContextId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(v.equipmentContextId) ||
        (v.unit !== "kg" && v.unit !== "lb") || !basis ||
        !physical(v.increment) || !physical(v.maxLoad) || v.increment > v.maxLoad ||
        (basis === Basis.DUMBBELL ? v.implementCount !== 1 && v.implementCount !== 2 : v.implementCount != null) ||
        (basis === Basis.ADDED && v.unit !== "kg")) return invalid();
    return { equipmentContextId: v.equipmentContextId, unit: v.unit, basis, increment: v.increment,
        maxLoad: v.maxLoad, implementCount: basis === Basis.DUMBBELL ? v.implementCount as 1 | 2 : null };
}

export function compatibleLoadProgression(
    p: IPlannedLoadProgression, exercise: Pick<IExercise, "equipment" | "exerciseType" | "trackingType">, perSide: boolean,
) {
    const { equipment, exerciseType, trackingType } = exercise;
    if (exerciseType === ExerciseType.CARDIO || exerciseType === ExerciseType.MOBILITY || equipment === Equipment.RESISTANCE_BAND) return false;
    const bodyweight = equipment === Equipment.BODYWEIGHT || exerciseType === ExerciseType.CALISTHENICS;
    if (bodyweight) return p.basis === Basis.ADDED && p.unit === "kg" && !perSide &&
        [TrackingType.REPS, TrackingType.WEIGHT_REPS, TrackingType.WEIGHT_DURATION].includes(trackingType);
    if (trackingType !== TrackingType.WEIGHT_REPS && trackingType !== TrackingType.WEIGHT_DURATION) return false;
    if (equipment === Equipment.DUMBBELL) return p.basis === Basis.DUMBBELL;
    if (p.basis === Basis.SIDE) return perSide || equipment === Equipment.SMITH || equipment === Equipment.BARBELL || equipment === Equipment.EZ_BAR;
    return p.basis === Basis.TOTAL;
}
