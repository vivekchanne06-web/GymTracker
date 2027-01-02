import { TrackingType, type Equipment, type ExerciseType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis, type IWorkoutSet } from "../../types/workoutSession.types.ts";
import type { ManualRecommendationTargets, RecommendationDecisionEvent, RecommendationDecisionTarget } from "../../types/aiRecommendation.types.ts";
import { updateWorkoutSetFields } from "../../validators/workoutSet.validator.ts";
import type { WorkoutRecommendationOutput } from "./recommendation.schema.ts";
import { AI_HISTORY_LIMITS } from "../../models/aiRecommendation.model.ts";

export class RecommendationDecisionError extends Error {
    constructor(readonly code: "INVALID_DECISION" | "DECISION_NOT_FOUND" | "DECISION_CONFLICT" |
        "DECISION_LIMIT" | "DECISION_CONTEXT_CHANGED" | "EQUIPMENT_CONFIRMATION_REQUIRED" | "DECISION_UNAVAILABLE") {
        super("The recommendation decision is unavailable or invalid.");
        this.name = "RecommendationDecisionError";
    }
}
const invalid = (): never => { throw new RecommendationDecisionError("INVALID_DECISION"); };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> =>
    object(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));

function parseTarget(value: unknown): RecommendationDecisionTarget {
    if (exact(value, ["kind", "slotIndex", "optionIndex"]) && value.kind === "exercise" &&
        integer(value.slotIndex, 0) && integer(value.optionIndex, 0))
        return { kind: "exercise", slotIndex: value.slotIndex, optionIndex: value.optionIndex };
    if (exact(value, ["kind", "cardioIndex"]) && value.kind === "cardio" && integer(value.cardioIndex, 0))
        return { kind: "cardio", cardioIndex: value.cardioIndex };
    return invalid();
}

export function parseDecision(value: unknown) {
    if (!object(value) || Object.keys(value).some(k => !["version", "expectedSequence", "target", "action", "manualTargets", "confirmEquipment"].includes(k)) ||
        !integer(value.version, 1, AI_HISTORY_LIMITS.revisionsPerOccurrence) ||
        !integer(value.expectedSequence, 0, AI_HISTORY_LIMITS.decisionEventsPerOccurrence) ||
        (value.action !== "accept" && value.action !== "reject" && value.action !== "override")) return invalid();
    if ((value.action === "override") !== Object.hasOwn(value, "manualTargets") ||
        (Object.hasOwn(value, "confirmEquipment") && (value.action !== "accept" || value.confirmEquipment !== true))) return invalid();
    return { version: value.version, expectedSequence: value.expectedSequence, target: parseTarget(value.target),
        action: value.action as RecommendationDecisionEvent["action"], manualTargets: value.manualTargets, confirmEquipment: value.confirmEquipment === true };
}

export function recommendationRow(recommendation: WorkoutRecommendationOutput, target: RecommendationDecisionTarget) {
    const row = target.kind === "exercise" ? recommendation.exercises.find(e => e.slotIndex === target.slotIndex && e.optionIndex === target.optionIndex) :
        recommendation.cardio.find(c => c.cardioIndex === target.cardioIndex);
    if (!row) throw new RecommendationDecisionError("DECISION_NOT_FOUND");
    return row;
}

// Numeric data-quality bounds only. The user is recording an independent
// intention, NOT an AI-validated new target or actual performed work.
const bounds = {
    reps: [1, 10000, true], sets: [1, 30, true], restSeconds: [0, 3600, true], durationSeconds: [1, 86400, true],
    distanceKm: [0, 1000, false], speedKmh: [0, 1000, false], inclinePercent: [0, 100, false],
    resistance: [0, 10000, false], assistanceLevel: [0, 10000, false],
} as const;
type Tracking = { trackingType: TrackingType; equipment: Equipment; exerciseType: ExerciseType; perSide: boolean };
export function parseManualTargets(value: unknown, tracking: Tracking | null): ManualRecommendationTargets {
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(k => k !== "load" && !Object.hasOwn(bounds, k))) return invalid();
    const output: ManualRecommendationTargets = {};
    for (const key of Object.keys(bounds) as (keyof typeof bounds)[]) {
        if (!Object.hasOwn(value, key)) continue;
        const amount = value[key];
        const [min, max, whole] = bounds[key];
        if (typeof amount !== "number" || !Number.isFinite(amount) || amount < min || amount > max ||
            (whole && !Number.isSafeInteger(amount))) return invalid();
        output[key] = amount;
    }
    if (Object.hasOwn(value, "load")) {
        const load = value.load;
        if (!exact(load, ["value", "unit", "basis", "implementCount"]) || typeof load.value !== "number" ||
            !Number.isFinite(load.value) || load.value < 0 || load.value > 10000 || (load.unit !== "kg" && load.unit !== "lb")) return invalid();
        const basis = Object.values(WorkoutLoadBasis).find(b => b === load.basis);
        if (!basis || (basis === WorkoutLoadBasis.DUMBBELL ? load.implementCount !== 1 && load.implementCount !== 2 : load.implementCount !== null) ||
            ((basis === WorkoutLoadBasis.ADDED || basis === WorkoutLoadBasis.ASSISTANCE) && load.unit !== "kg")) return invalid();
        output.load = { value: load.value, unit: load.unit, basis, implementCount: load.implementCount as 1 | 2 | null };
    }
    if (!tracking) {
        if (output.load || output.reps !== undefined || output.sets !== undefined || output.restSeconds !== undefined ||
            output.assistanceLevel !== undefined) return invalid();
        return output;
    }
    // Reuse the existing set-tracking field compatibility rules on a transient
    // empty set; do not save or mark completed. No automatic AI values survive.
    const { load, sets: _sets, restSeconds: _rest, distanceKm, speedKmh, inclinePercent, ...metrics } = output;
    const patch: Record<string, unknown> = { ...metrics,
        ...(distanceKm !== undefined ? { distance: distanceKm } : {}),
        ...(speedKmh !== undefined ? { speed: speedKmh } : {}),
        ...(inclinePercent !== undefined ? { incline: inclinePercent } : {}),
    };
    if (load) {
        const field = load.basis === WorkoutLoadBasis.ADDED ? "additionalWeight" :
            load.basis === WorkoutLoadBasis.ASSISTANCE ? "assistanceWeight" : "weight";
        Object.assign(patch, { [field]: load.value, loadBasis: load.basis, loadUnit: load.unit,
            ...(load.implementCount !== null ? { implementCount: load.implementCount } : {}) });
    }
    try {
        if (Object.keys(patch).length) updateWorkoutSetFields({ setNumber: 1, completed: false } as IWorkoutSet, tracking, patch);
    } catch { return invalid(); }
    if (load?.basis === WorkoutLoadBasis.ASSISTANCE && output.assistanceLevel !== undefined) return invalid();
    return output;
}

function decisionKey(target: RecommendationDecisionTarget) {
    return target.kind === "exercise" ? `exercise:${target.slotIndex}:${target.optionIndex}` : `cardio:${target.cardioIndex}`;
}
function groupKey(target: RecommendationDecisionTarget) {
    return target.kind === "exercise" ? `slot:${target.slotIndex}` : "cardio";
}

// Replay the prefix for one immutable recommendation version. A later positive
// choice replaces the prior selection in its slot; rejection clears only that
// selection and does not revive an older alternative. Earlier events remain.
export function effectiveDecisions(events: RecommendationDecisionEvent[], version: number, throughSequence: number) {
    const latest = new Map<string, RecommendationDecisionEvent>();
    const chosen = new Map<string, string>();
    for (const event of events) {
        if (event.version !== version || event.sequence > throughSequence) continue;
        const key = decisionKey(event.target), group = groupKey(event.target);
        latest.set(key, event);
        if (event.action !== "reject") chosen.set(group, key);
        else if (chosen.get(group) === key) chosen.delete(group);
    }
    return [...latest.values()].map(event => ({
        ...event, selected: chosen.get(groupKey(event.target)) === decisionKey(event.target),
    }));
}
