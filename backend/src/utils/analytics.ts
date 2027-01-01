import { needsDevice } from "../types/exercise.types.ts";
import { Equipment, TrackingType as Mode } from "../types/exercise.types.ts";
import {
    WorkoutSetType as Kind,
    WorkoutLoadBasis as Basis,
    WorkoutStatus,
    type IWorkoutSet,
    type IWorkoutSessionExercise,
    type IWorkoutSession,
} from "../types/workoutSession.types.ts";
import { getWorkoutSetTotals } from "./workoutSetTotals.ts";

export const formulaVersion = "gymtracker-analytics-v1";
export const performed = [WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL];
export const round = (n: number) => Number(n.toFixed(6));
export const observed = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
export const kindOf = (set: IWorkoutSet) => set.setType ?? (set.isWarmup ? Kind.WARM_UP : Kind.WORKING);
export const completed = (set: IWorkoutSet) => set.completed && (!set.status || set.status === "completed");
export const working = (set: IWorkoutSet) => completed(set) && !set.isWarmup && kindOf(set) === Kind.WORKING;

export class Sample {
    count = 0;
    sum = 0;
    add(value: unknown) {
        if (observed(value)) {
            this.sum += value;
            this.count++;
        }
    }
    get total() {
        return this.count ? round(this.sum) : null;
    }
    get mean() {
        return this.count ? round(this.sum / this.count) : null;
    }
}

export function change(previous: number | null, current: number | null) {
    if (previous === null || current === null)
        return { absolute: null, percent: null, direction: "insufficient" };
    return {
        absolute: round(current - previous),
        percent: previous === 0 ? null : round((100 * (current - previous)) / previous),
        direction: current > previous ? "up" : current < previous ? "down" : "stable",
    };
}

export function duration(
    session: Pick<
        IWorkoutSession,
        "startedAt" | "completedAt" | "pausedDurationMs" | "correctedDurationSeconds"
    >,
) {
    const ms = session.completedAt && session.completedAt.getTime() - session.startedAt.getTime();
    const elapsedSeconds = observed(ms) && ms >= 0 ? ms / 1000 : null;
    const pause = session.pausedDurationMs;
    const unpausedSeconds =
        session.correctedDurationSeconds ??
        (observed(pause) && elapsedSeconds !== null && pause >= 0 && pause <= elapsedSeconds * 1000
            ? elapsedSeconds - pause / 1000
            : null);
    return {
        elapsedSeconds,
        unpausedSeconds,
        pausedSeconds: observed(pause) ? pause / 1000 : null,
        source:
            session.correctedDurationSeconds != null
                ? "corrected"
                : unpausedSeconds === null
                  ? "unknown"
                  : "timestamps",
    };
}

export function estimatedMax(kg: number | null, reps: number | null) {
    return observed(kg) && kg > 0 && observed(reps) && Number.isInteger(reps) && reps >= 2 && reps <= 10
        ? round(kg * (1 + reps / 30))
        : null;
}

type Movement = Pick<IWorkoutSessionExercise, "trackingType" | "equipment" | "perSide" | "equipmentContextId">;

// Keep side pairs intact. Never combine a maximum weight from one side with reps from the other.
export function normalizeSet(ex: Movement, set: IWorkoutSet) {
    const assisted =
        set.loadBasis === Basis.ASSISTANCE || set.assistanceWeight != null || set.assistanceLevel != null;
    const basis = assisted
        ? Basis.ASSISTANCE
        : (set.loadBasis ?? (set.additionalWeight != null ? Basis.ADDED : "legacy"));
    const volumeApplicable =
        !assisted &&
        (ex.trackingType === Mode.WEIGHT_REPS || (ex.trackingType === Mode.REPS && basis === Basis.ADDED));
    const machine =
        needsDevice(ex.equipment) ||
        ex.trackingType === Mode.RESISTANCE_REPS ||
        ex.trackingType === Mode.DURATION_RESISTANCE ||
        set.assistanceLevel != null;
    const comparable =
        (!machine || !!ex.equipmentContextId) && !(basis === "legacy" && ex.equipment === Equipment.DUMBBELL);
    const sides = set.left || set.right ? (["left", "right"] as const).filter((k) => set[k]) : [null];
    const samples = sides.map((side) => {
        const entry = side ? set[side]! : set;
        const totals = getWorkoutSetTotals(side ? { ...set, left: entry, right: undefined } : set, ex.perSide);
        const kg = !assisted && observed(totals.maxWeight) ? totals.maxWeight : null;
        const reps = entry.reps ?? null;
        const seconds = entry.durationSeconds ?? null;
        const volume = volumeApplicable && kg !== null && reps !== null ? round(totals.volume) : null;
        const estimate =
            working(set) &&
            comparable &&
            ex.trackingType === Mode.WEIGHT_REPS &&
            !!ex.equipment &&
            basis !== Basis.ADDED
                ? estimatedMax(kg, reps)
                : null;
        return {
            side,
            kg,
            reps,
            seconds,
            volume,
            estimated1RMKg: estimate,
            assistanceKg:
                set.assistanceWeight == null
                    ? null
                    : round(set.assistanceWeight * (set.loadUnit === "lb" ? 0.45359237 : 1)),
        };
    });
    const total = getWorkoutSetTotals(set, ex.perSide);
    const available = volumeApplicable && samples.every((item) => item.volume !== null);
    return {
        kind: kindOf(set),
        working: working(set),
        basis,
        comparable,
        samples,
        unitAssumption: set.loadUnit ? null : "legacy-kg",
        symmetricSidesAssumed: ex.perSide && !set.left && !set.right,
        reps: samples.some((s) => s.reps !== null) ? total.reps : null,
        seconds: samples.some((s) => s.seconds !== null) ? total.duration : null,
        volumeKgReps: available ? round(total.volume) : null,
        volumeStatus: available ? "calculated" : volumeApplicable ? "missing" : "inapplicable",
    };
}

// Request/session-scoped only. Lean history is immutable during aggregation;
// never reuse across sessions, requests, owners or data revisions.
export function sessionNormalizer(): typeof normalizeSet {
    const cache = new Map<Movement, Map<IWorkoutSet, ReturnType<typeof normalizeSet>>>();
    return (exercise, set) => {
        let bySet = cache.get(exercise);
        if (!bySet) cache.set(exercise, bySet = new Map());
        let result = bySet.get(set);
        if (!result) bySet.set(set, result = normalizeSet(exercise, set));
        return result;
    };
}
