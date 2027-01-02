import type {
    IWorkoutSessionExercise as Exercise,
    IWorkoutSet as Set,
    IWorkoutSession,
} from "../../types/workoutSession.types";
import type { Draft } from "../../hooks/useWorkoutDraft";
import type { useWorkoutSession } from "../../hooks/useWorkoutSession";
import type { RestControl } from "./RestTimer";
export type Logging = {
    session: IWorkoutSession;
    workout: ReturnType<typeof useWorkoutSession>;
    draft: Draft;
    rest: React.RefObject<RestControl | null>;
    auto: boolean;
};
export const nameOf = (e: Exercise) => e.exerciseName || e.exerciseSlug.replaceAll("-", " ");
export const identity = (e: Exercise, i: number) => e.exerciseId || String(i);
export const scopeOf = (e: Exercise, i: number, s: Set) =>
    "set-" + identity(e, i) + "-" + e.exerciseSlug + "-" + (s.setId || s.setNumber);
export const pending = (s: Set) => !s.completed && s.status !== "skipped" && s.status !== "incomplete";
export const working = (s: Set) => (s.setType ? s.setType === "working" : !s.isWarmup);
export function totals(s: IWorkoutSession) {
    const sets = s.exercises.flatMap((e) => e.sets);
    const count = sets.filter((t) => t.completed).length;
    const remaining = s.exercises.filter((e) => !e.skipped).flatMap((e) => e.sets.filter(pending)).length;
    return { count, total: sets.length, remaining, skipped: sets.length - count - remaining };
}
export function duration(s: IWorkoutSession, now: number) {
    return Math.max(
        0,
        Math.floor(
            ((s.pausedAt ? Date.parse(s.pausedAt) : s.completedAt ? Date.parse(s.completedAt) : now) -
                Date.parse(s.startedAt) -
                (s.pausedDurationMs || 0)) /
                1000,
        ),
    );
}
export function plan(e: Exercise, s: IWorkoutSession) {
    return s.planSnapshot?.day.exercises[e.plannedSlotIndex ?? -1]?.options.find(
        (o) => o.exerciseSlug === e.exerciseSlug,
    );
}
export function seconds({ session, draft }: Logging, e: Exercise, i: number) {
    return Number(
        draft.fields.get("rest/" + identity(e, i)) ??
            e.plannedRestSeconds ??
            plan(e, session)?.restSeconds ??
            60,
    );
}
type Range = { min: number; max: number; unit?: string; basis?: string };
export type Outcomes = {
    decisions: {
        selected: boolean;
        target: { kind: string; slotIndex: number; optionIndex: number };
        action: string;
        manualTargets?: Record<string, number>;
    }[];
    recommendedExercises: {
        slotIndex: number;
        optionIndex: number;
        exerciseSlug: string;
        trackingType: string;
        perSide: boolean;
        targets: Record<string, Range | null>;
    }[];
};
export function accepted(data: Outcomes | undefined, e: Exercise) {
    const d = data?.decisions.find(
        (d) => d.selected && d.target.kind === "exercise" && d.target.slotIndex === e.plannedSlotIndex,
    );
    if (!d || d.action === "reject") return;
    const r = data?.recommendedExercises.find(
        (r) =>
            r.slotIndex === d.target.slotIndex &&
            r.optionIndex === d.target.optionIndex &&
            r.exerciseSlug === e.exerciseSlug &&
            r.trackingType === e.trackingType &&
            r.perSide === e.perSide,
    );
    if (!r) return;
    const values: Record<string, string> = {};
    const parts: string[] = [];
    for (const [key, label] of Object.entries({
        load: "kg",
        reps: "reps",
        durationSeconds: "s",
        distanceKm: "km",
        resistance: "resistance",
        sets: "sets",
        restSeconds: "s rest",
    })) {
        const range = r.targets[key],
            manual = d.manualTargets?.[key];
        const min = d.action === "override" ? manual : range?.min,
            max = d.action === "override" ? manual : range?.max;
        if (min == null || max == null) continue;
        const unit = range?.unit || label;
        parts.push(
            (min === max ? min : min + "–" + max) +
                " " +
                unit +
                (range?.basis && range.basis !== "total-external" ? " " + range.basis : ""),
        );
        if (key === "load" && (unit !== "kg" || range?.basis !== "total-external")) continue;
        values[key === "load" ? "weight" : key === "distanceKm" ? "distance" : key] = String(min);
    }
    if (parts.length) return { text: parts.join(" · "), values };
}
