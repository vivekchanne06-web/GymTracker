import { needsDevice } from "../../types/exercise.types.ts";
import { Equipment, TrackingType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis as Basis, WorkoutStatus } from "../../types/workoutSession.types.ts";
import type { PreparedAIWorkout } from "./safety.service.ts";
import { RecommendationValidationError, type ExerciseRecommendation, type CardioRecommendation, type WorkoutRecommendationOutput } from "./recommendation.schema.ts";
import { validateWorkoutRecommendation } from "./recommendation.validator.ts";
import { LOAD_PROGRESSION_POLICY as P } from "./progression.policy.ts";

export const RECOMMENDATION_POLICY_VERSION = "recorded-comparable-v3";
const MAX_AGE_DAYS = 90; // Existing analytics stale-history convention.
const MAX_REST_SECONDS = 3600; // Existing workout-plan validation limit.
type Exercise = PreparedAIWorkout["providerContext"]["exercises"][number];
type Set = Exercise["recent"]["sessions"][number]["sets"][number];
type Targets = ExerciseRecommendation["targets"];
type Range = { min: number; max: number };
type Context = PreparedAIWorkout["providerContext"];
type Slot = Context["upcomingWorkout"]["slots"][number];
type Option = Slot["options"][number];
type Session = Exercise["recent"]["sessions"][number];
const fail = (code: "INSUFFICIENT_EVIDENCE" | "UNSAFE_TARGET") => { throw new RecommendationValidationError(code); };
const known = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const recent = (age: number | null) => known(age) && age <= MAX_AGE_DAYS;
const eq = (a: number, b: number) => Math.abs(a - b) <= 1e-8;

// The recent projection consists of completed working sets only. A cited
// unrelated feedback/PR reference is never a load observation.
function sessions(exercise: Exercise, rec: ExerciseRecommendation) {
    return exercise.recent.sessions.filter(s => recent(s.daysAgo) &&
        (s.status === WorkoutStatus.COMPLETED || s.status === WorkoutStatus.PARTIAL))
        .map((s, sessionIndex) => ({
            sessionIndex, daysAgo: s.daysAgo!,
            sets: s.sets.filter(set => {
                const o = s.occurrences.find(item => item.index === set.occurrenceIndex);
                return !!o && o.metadataMatchesCatalog && o.trackingType === exercise.trackingType &&
                    o.equipment === exercise.equipment && o.perSide === rec.perSide &&
                    (!rec.perSide || (set.samples.some(p => p.side === "left") && set.samples.some(p => p.side === "right") &&
                        !set.symmetricSidesAssumed));
            }),
            occurrences: s.occurrences,
        }));
}

function matchesEquipment(exercise: Exercise, rec: ExerciseRecommendation, set: Set,
    s: Pick<Session, "occurrences">) {
    const o = s.occurrences.find(item => item.index === set.occurrenceIndex)!;
    const t = rec.targets;
    const equipment = o.equipmentContext;
    const band = set.band ?? null;
    if (!set.comparableWithinContext || equipment !== t.equipmentContextRef || band !== t.bandRef) return false;
    const machine = needsDevice(exercise.equipment);
    const banded = exercise.equipment === Equipment.RESISTANCE_BAND || band !== null;
    if ((machine && !equipment) || (banded && !band)) return false;
    if ((t.assistanceLevel || t.resistance || t.load?.basis === Basis.ASSISTANCE) &&
        !equipment && !(exercise.equipment === Equipment.RESISTANCE_BAND && band)) return false;
    return true;
}

function completedEffort(set: Set, rec: ExerciseRecommendation) {
    const repsMode = [TrackingType.WEIGHT_REPS, TrackingType.REPS, TrackingType.RESISTANCE_REPS].includes(rec.trackingType);
    return set.samples.length > 0 && set.samples.every(v => {
        const observed = repsMode ? v.reps : v.seconds;
        return known(observed) && observed > 0;
    });
}
function physicalReading(set: Set, rec: ExerciseRecommendation): number | null {
    const load = rec.targets.load!;
    if (set.basis !== load.basis || (set.implementCount ?? null) !== load.implementCount ||
        !set.loadUnit || set.unitAssumption ||
        (load.basis === Basis.DUMBBELL && (load.implementCount !== 1 && load.implementCount !== 2)) ||
        (load.basis !== Basis.DUMBBELL && load.implementCount !== null)) return null;
    // Require a paired effort metric. A reading without completed reps/time
    // is not evidence of demonstrated exercise performance.
    if (!completedEffort(set, rec)) return null;
    if (load.basis === Basis.ASSISTANCE) {
        // The projection explicitly normalizes physical assistance to kg.
        if (load.unit !== "kg" || set.samples.some(v => !known(v.assistanceKg))) return null;
        const readings = set.samples.map(v => v.assistanceKg!);
        return readings.every(v => eq(v, readings[0])) ? readings[0] : null;
    }
    if (load.basis === Basis.ADDED) {
        return load.unit === "kg" && set.loadUnit === "kg" && known(set.additionalWeightKg) &&
            set.samples.every(v => known(v.kg)) ? set.additionalWeightKg : null;
    }
    if (load.unit !== set.loadUnit || set.samples.some(v => !known(v.kg))) return null;
    if (load.basis === Basis.SIDE && !rec.perSide &&
        (!rec.targets.equipmentContextRef || !known(set.equipmentWeight))) return null;
    if (rec.perSide) {
        return known(set.rawLeftWeight) && known(set.rawRightWeight) ? Math.min(set.rawLeftWeight, set.rawRightWeight) : null;
    }
    return set.samples.some(p => p.side) || !known(set.rawWeight) ? null : set.rawWeight;
}

// Validate (never generate) a single model-selected step. Only the owner's
// upcoming option declares available increments; historic load differences
// and generic equipment types cannot establish availability.
function checkLoadIncrease(exercise: Exercise, rec: ExerciseRecommendation, option: Option, slot: Slot, feedback: Context["feedback"]) {
    const t = rec.targets;
    const config = option.loadProgression;
    const load = t.load;
    if (!load || t.assistanceLevel || t.resistance || t.bandRef || load.basis === Basis.ASSISTANCE) fail("UNSAFE_TARGET");
    if (!config || config.source !== "owner-declared-equipment" || !config.equipmentContextRef ||
        config.equipmentContextRef !== t.equipmentContextRef || config.unit !== load!.unit ||
        config.basis !== load!.basis || config.implementCount !== load!.implementCount ||
        !known(config.increment) || config.increment <= 0 || !known(config.maxLoad)) fail("INSUFFICIENT_EVIDENCE");
    const available = config!;
    const candidate = load!;

    // Recent fatigue/energy and the existing symptom/check-in gates can veto
    // an increase. Missing optional history is not interpreted as recovery.
    if (feedback.recent.some(f => known(f.daysAgo) && f.daysAgo <= P.feedbackWindowDays &&
        ((known(f.fatigue) && f.fatigue >= P.highFatigue) || (known(f.energy) && f.energy <= P.lowEnergy))))
        fail("UNSAFE_TARGET");

    if (exercise.recent.sessions.some(s => !known(s.daysAgo) &&
        s.occurrences.some(o => o.equipmentContext === available.equipmentContextRef))) fail("INSUFFICIENT_EVIDENCE");
    const window = exercise.recent.sessions.filter(s => known(s.daysAgo) && s.daysAgo <= P.historyWindowDays);
    // A truncated session could hide a low-effort failure or different reading.
    // Do not cherry-pick from a partially visible projection.
    if (window.some(s => s.omittedWorkingSets !== 0)) fail("INSUFFICIENT_EVIDENCE");
    const relevant = window.filter(s => s.occurrences.some(o => o.equipmentContext === available.equipmentContextRef))
        .sort((a, b) => a.daysAgo! - b.daysAgo!)
        .slice(0, P.minimumDistinctDays);
    if (relevant.length !== P.minimumDistinctDays ||
        new Set(relevant.map(s => s.daysAgo)).size !== P.minimumDistinctDays ||
        relevant[0].daysAgo! > P.maxDaysSinceLatest ||
        relevant.some((s, i) => i > 0 && s.daysAgo! - relevant[i - 1].daysAgo! > P.maxGapDays) ||
        relevant.some(s => s.status !== WorkoutStatus.COMPLETED)) fail("INSUFFICIENT_EVIDENCE");

    const timed = exercise.trackingType === TrackingType.WEIGHT_DURATION;
    const plannedEffort = timed ? (option.maxDurationSeconds ?? option.minDurationSeconds) : (option.maxReps ?? option.minReps);
    const effortTarget = timed ? t.durationSeconds : t.reps;
    const plannedSets = t.sets ?? slot.sets;
    const actualRest = t.restSeconds ?? option.restSeconds;
    if (!known(plannedEffort) || plannedEffort <= 0 || !effortTarget ||
        !Number.isSafeInteger(plannedSets) || plannedSets < 1 || plannedSets > slot.sets ||
        !known(actualRest) || !known(option.restSeconds) || actualRest < option.restSeconds)
        fail("UNSAFE_TARGET");

    let baseline: number | undefined;
    let equipmentWeight: number | undefined;
    for (const session of relevant) {
        const occurrences = session.occurrences.filter(o => o.equipmentContext === available.equipmentContextRef);
        // Two exercise occurrences with different targets/configurations
        // cannot establish a single repeatable baseline for this option.
        if (occurrences.length !== 1) fail("INSUFFICIENT_EVIDENCE");
        const o = occurrences[0];
        if (!o.metadataMatchesCatalog || o.trackingType !== exercise.trackingType ||
            o.equipment !== exercise.equipment || o.perSide !== rec.perSide) fail("INSUFFICIENT_EVIDENCE");
        const sets = session.sets.filter(s => s.occurrenceIndex === o.index);
        if (sets.length < plannedSets || !sets.some(s => rec.evidenceRefs.includes(s.evidence)))
            fail("INSUFFICIENT_EVIDENCE");
        for (const set of sets) {
            if (!matchesEquipment(exercise, rec, set, session) ||
                (rec.perSide && (set.symmetricSidesAssumed || set.samples.length !== 2 ||
                    !set.samples.some(v => v.side === "left") || !set.samples.some(v => v.side === "right") ||
                    !known(set.rawLeftWeight) || !known(set.rawRightWeight) || !eq(set.rawLeftWeight, set.rawRightWeight))))
                fail("INSUFFICIENT_EVIDENCE");
            const reading = physicalReading(set, rec);
            if (reading === null || reading <= 0 || (baseline !== undefined && !eq(reading, baseline)))
                fail("INSUFFICIENT_EVIDENCE");
            baseline = reading!;
            // A different bar/plate loading configuration invalidates an
            // otherwise matching raw per-plate reading.
            if (candidate.basis === Basis.SIDE && !rec.perSide) {
                if (!known(set.equipmentWeight) || (equipmentWeight !== undefined && !eq(set.equipmentWeight, equipmentWeight)))
                    fail("INSUFFICIENT_EVIDENCE");
                equipmentWeight = set.equipmentWeight;
            }
            const rpeKnown = known(set.rpe), rirKnown = known(set.rir);
            if ((!rpeKnown && !rirKnown) ||
                (set.rpe != null && (!rpeKnown || set.rpe <= 0 || set.rpe > P.maxRpe)) ||
                (set.rir != null && (!rirKnown || set.rir < P.minRir || set.rir > 10 || !Number.isInteger(set.rir))) ||
                (t.reps && set.samples.some(v => !known(v.reps) || t.reps!.max > v.reps)) ||
                (t.durationSeconds && set.samples.some(v => !known(v.seconds) || t.durationSeconds!.max > v.seconds)) ||
                set.samples.some(v => {
                    const actual = timed ? v.seconds : v.reps;
                    return !known(actual) || actual < plannedEffort! || actual < effortTarget!.max;
                }) ||
                (known(set.restSeconds) && actualRest < set.restSeconds))
                fail("UNSAFE_TARGET");
        }
    }

    if (baseline === undefined) fail("INSUFFICIENT_EVIDENCE");
    // No backend-generated target: reject if the AI's chosen exact reading
    // isn't one available increment, exceeds configured availability or is
    // above the conservative relative ceiling. No rounding/fallback.
    const change = candidate.min - baseline!;
    if (!eq(candidate.min, candidate.max) || change <= 0 || !eq(change, available.increment) ||
        change > baseline! * P.maxRelativeIncrease + 1e-8 || candidate.max > available.maxLoad + 1e-8)
        fail("UNSAFE_TARGET");
}

function checkLoad(exercise: Exercise, rec: ExerciseRecommendation, history: ReturnType<typeof sessions>) {
    const t = rec.targets;
    if (!t.load && !t.assistanceLevel && !t.resistance) {
        if (t.equipmentContextRef || t.bandRef) fail("INSUFFICIENT_EVIDENCE");
        return;
    }
    if (rec.action === "collect-data" || rec.action === "no-target") fail("UNSAFE_TARGET");
    const eligible = history.flatMap(s => s.sets.flatMap(set => {
        if (!matchesEquipment(exercise, rec, set, s)) return [];
        const reading = t.load ? physicalReading(set, rec) : null;
        if ((t.load && reading === null) ||
            (t.assistanceLevel && (!known(set.assistanceLevel) || set.basis !== Basis.ASSISTANCE)) ||
            (t.resistance && !known(set.resistance))) return [];
        if (!completedEffort(set, rec)) return [];
        return [{ daysAgo: s.daysAgo, sessionIndex: s.sessionIndex, set, reading }];
    }));
    const newest = Math.min(...eligible.map(v => v.daysAgo));
    const latestSession = Math.min(...eligible.filter(v => v.daysAgo === newest).map(v => v.sessionIndex));
    const cited = eligible.filter(v => v.sessionIndex === latestSession && rec.evidenceRefs.includes(v.set.evidence));
    if (!cited.length) fail("INSUFFICIENT_EVIDENCE");
    const supported = cited.some(({ set, reading }) => {
        // Do not combine a heavy reading with reps/time from a different
        // session, side, equipment or set. Joint progression is not enabled.
        if ((t.reps && set.samples.some(v => !known(v.reps) || t.reps!.max > v.reps)) ||
            (t.durationSeconds && set.samples.some(v => !known(v.seconds) || t.durationSeconds!.max > v.seconds))) return false;
        if (t.load) {
            if (t.load.basis === Basis.ASSISTANCE) {
                if (!eq(t.load.min, reading!) || !eq(t.load.max, reading!)) return false;
                if (rec.action === "reduce-load") return false;
            } else {
                if (t.load.max > reading!) return false;
                if (rec.action === "maintain" && !eq(t.load.max, reading!)) return false;
                if (rec.action === "reduce-load" && t.load.max >= reading!) return false;
            }
        }
        // Device-specific levels are not physical loads; unknown increment or
        // direction means repeat only, not automatically increase/decrease.
        return (!t.assistanceLevel || (eq(t.assistanceLevel.min, set.assistanceLevel!) && eq(t.assistanceLevel.max, set.assistanceLevel!))) &&
            (!t.resistance || (eq(t.resistance.min, set.resistance!) && eq(t.resistance.max, set.resistance!)));
    });
    if (!supported) fail("UNSAFE_TARGET");
}

// Non-load targets may draw on the plan or cited recent actual results. This
// is an upper envelope, not an algorithm generating a suggested progression.
function ceiling(range: Range | null, ...sources: unknown[]) {
    if (range && range.max > Math.max(-1, ...sources.filter(known))) fail("UNSAFE_TARGET");
}

function checkEndurance(t: CardioRecommendation["targets"], plan: { seconds?: number | null; distance?: number | null; speed?: number | null; incline?: number | null },
    readings: { seconds?: number | null; distance?: number | null; speed?: number | null; incline?: number | null }[]) {
    ceiling(t.durationSeconds, plan.seconds, ...readings.map(v => v.seconds));
    ceiling(t.distanceKm, plan.distance, ...readings.map(v => v.distance));
    ceiling(t.speedKmh, plan.speed, ...readings.map(v => v.speed));
    ceiling(t.inclinePercent, plan.incline, ...readings.map(v => v.incline));
    if (t.paceSecondsPerKm) {
        const speeds = [plan, ...readings].flatMap(v => [
            ...(known(v.speed) && v.speed > 0 ? [v.speed] : []),
            ...(known(v.seconds) && v.seconds > 0 && known(v.distance) && v.distance > 0 ? [3600 * v.distance / v.seconds] : []),
        ]);
        if (!speeds.length || t.paceSecondsPerKm.min < 3600 / Math.max(...speeds) ||
            t.paceSecondsPerKm.max > 3600 / Math.min(...speeds)) fail("UNSAFE_TARGET");
        if (t.speedKmh && (t.speedKmh.max <= 0 || t.paceSecondsPerKm.max < 3600 / t.speedKmh.max ||
            (t.speedKmh.min > 0 && t.paceSecondsPerKm.min > 3600 / t.speedKmh.min))) fail("UNSAFE_TARGET");
    }
    // When all three are supplied, at least one combination must agree.
    if (t.distanceKm && t.durationSeconds && t.speedKmh &&
        (t.distanceKm.min > t.speedKmh.max * t.durationSeconds.max / 3600 ||
            t.distanceKm.max < t.speedKmh.min * t.durationSeconds.min / 3600)) fail("UNSAFE_TARGET");
}

function checkAction(rec: ExerciseRecommendation | CardioRecommendation) {
    const t = rec.targets as Partial<Targets>;
    const numeric = Object.entries(t).some(([key, value]) => key !== "equipmentContextRef" && key !== "bandRef" && value !== null);
    if ((!numeric && rec.action !== "no-target" && rec.action !== "collect-data") ||
        (rec.action === "increase-load" && (!t.load || t.load.basis === Basis.ASSISTANCE || !("usesSelfReportedStrength" in rec))) ||
        (rec.action === "reduce-load" && (!t.load || t.load.basis === Basis.ASSISTANCE || !("usesSelfReportedStrength" in rec))) ||
        ((rec.action === "increase-reps" || rec.action === "reduce-reps") && !t.reps) ||
        (rec.action === "adjust-sets" && t.sets == null) || (rec.action === "adjust-rest" && t.restSeconds == null) ||
        (rec.action === "adjust-endurance" && ![t.durationSeconds, t.distanceKm, t.speedKmh, t.paceSecondsPerKm, t.inclinePercent, t.resistance].some(v => v != null)))
        fail("UNSAFE_TARGET");
}

// Do not expose arbitrary model prose (including numbers written as words,
// unsafe advice or prompt-injected material). The model chooses structured
// actions/targets; explanations are rendered from the accepted action.
const reasons: Record<ExerciseRecommendation["action"], string> = {
    "increase-load": "The AI selected one declared equipment increment after repeated comparable recorded performance.",
    "increase-reps": "The suggested repetition target is within available plan or recorded limits.",
    "maintain": "The AI selected a target within available recorded or planned limits.",
    "reduce-load": "The suggested load is below a cited comparable recorded reading.",
    "reduce-reps": "The AI selected a repetition adjustment within available limits.",
    "adjust-rest": "The AI selected a rest adjustment.",
    "adjust-sets": "The AI selected a set adjustment within planned volume.",
    "adjust-endurance": "The AI selected endurance targets within available limits.",
    "deload": "The AI selected a conservative adjustment for review.",
    "collect-data": "No numerical load is recommended; record actual comfortable performance for future comparisons.",
    "adjust": "The AI selected an adjustment within available limits.",
    "no-target": "No numerical target is recommended for this option.",
};

function explain<T extends ExerciseRecommendation | CardioRecommendation>(rec: T, discomfort = false): T {
    const t = rec.targets as Partial<Targets>;
    const limitations = [
        ...(rec.action === "collect-data" || rec.action === "no-target" ? ["Available data or safety constraints may limit recommendations."] : []),
        ...("usesSelfReportedStrength" in rec && rec.usesSelfReportedStrength ? ["Self-reported strength is unverified and does not establish a numerical load."] : []),
        ...(t.load || t.resistance || t.assistanceLevel ? ["Valid only for the same recorded load basis, equipment and side configuration."] : []),
        ...(rec.action === "increase-load" ? ["Confirm the declared equipment increment and availability before use."] : []),
    ];
    return { ...rec, reason: discomfort ? "Recent recorded discomfort limits recommendations for this exercise." : reasons[rec.action],
        limitations, safetyNotes: ["Optional suggestion, not a safety guarantee. Continue manually if the target is unsuitable."] };
}

function comparableReps(set: Set, perSide: boolean) {
    const values = set.samples.map(v => v.reps).filter(known);
    if (perSide && values.length !== 2) return null;
    return values.length ? Math.min(...values) : null;
}

export function validateRecommendationSemantics(value: unknown, prepared: PreparedAIWorkout): WorkoutRecommendationOutput {
    const output = validateWorkoutRecommendation(value, prepared);
    const p = prepared.providerContext;
    const exercises = output.exercises.map(rec => {
        const exercise = p.exercises.find(e => e.ref === rec.exerciseRef)!;
        const slot = p.upcomingWorkout.slots.find(s => s.slotIndex === rec.slotIndex)!;
        const option = slot.options.find(o => o.optionIndex === rec.optionIndex)!;
        const t = rec.targets;
        const discomfort = p.feedback.recent.some(f => recent(f.daysAgo) &&
            f.discomfort.some(d => d.exerciseRef === rec.exerciseRef && d.severity > 0));
        if (discomfort && rec.action !== "no-target") fail("UNSAFE_TARGET");
        checkAction(rec);
        const history = sessions(exercise, rec);
        if (rec.action === "increase-load") checkLoadIncrease(exercise, rec, option, slot, p.feedback);
        else checkLoad(exercise, rec, history);
        const cited = history.flatMap(s => s.sets.filter(set => rec.evidenceRefs.includes(set.evidence)));
        if (rec.action === "increase-reps" || rec.action === "reduce-reps") {
            const observedReps = cited.map(s => comparableReps(s, rec.perSide)).filter(known);
            if (!observedReps.length ||
                (rec.action === "increase-reps" && t.reps!.max <= Math.max(...observedReps)) ||
                (rec.action === "reduce-reps" && t.reps!.max >= Math.max(...observedReps))) fail("UNSAFE_TARGET");
        }
        ceiling(t.reps, option.maxReps, option.minReps,
            ...cited.map(s => comparableReps(s, rec.perSide)));
        if ((t.sets !== null && t.sets > slot.sets) || (t.restSeconds !== null && t.restSeconds > MAX_REST_SECONDS)) fail("UNSAFE_TARGET");
        checkEndurance(t, { seconds: option.maxDurationSeconds ?? option.minDurationSeconds, distance: option.targetDistance },
            cited.flatMap(s => s.samples.map(v => ({ seconds: v.seconds, distance: s.distanceKm, speed: s.speedKmh, incline: s.inclinePercent }))));
        return explain(rec, discomfort);
    });
    const cardio = output.cardio.map(rec => {
        const option = p.upcomingWorkout.cardio.find(o => o.cardioIndex === rec.cardioIndex)!;
        const group = p.endurance.find(e => e.type === rec.type);
        const cited = (group?.recent ?? []).filter(v => recent(v.daysAgo) && rec.evidenceRefs.includes(v.evidence));
        checkAction(rec);
        // A modality-level history has no machine identity, calibration or
        // resistance direction. No load recommendations on that evidence.
        if (rec.targets.resistance !== null) fail("INSUFFICIENT_EVIDENCE");
        checkEndurance(rec.targets, { seconds: option.durationMinutes === null ? null : option.durationMinutes * 60, speed: option.speedKmh, incline: option.inclinePercent },
            cited.map(v => ({ seconds: v.seconds, distance: v.distanceKm, speed: v.speedKmh, incline: v.inclinePercent })));
        return explain(rec);
    });
    // The optional suggestion field remains in the approved schema. Arbitrary
    // prose is withheld until a separately evaluated advisory policy exists.
    return { ...output, exercises, cardio, optionalSuggestions: [] };
}
