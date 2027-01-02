import { Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import type { buildUpcomingWorkoutContext } from "./context.builder.ts";
import {
    parseWorkoutRecommendation, RecommendationValidationError,
    type ExerciseRecommendation, type CardioRecommendation, type WorkoutRecommendationOutput,
} from "./recommendation.schema.ts";

type Prepared = Awaited<ReturnType<typeof buildUpcomingWorkoutContext>>;
type Exercise = Prepared["providerContext"]["exercises"][number];
type Cardio = Prepared["providerContext"]["endurance"][number];
type Targets = ExerciseRecommendation["targets"];

function fail(code: RecommendationValidationError["code"]): never { throw new RecommendationValidationError(code); }

function validRange(range: { min: number; max: number } | null, min = 0) {
    return range === null || (range.min >= min && range.max >= range.min);
}

function validateEndurance(targets: CardioRecommendation["targets"]) {
    if (!validRange(targets.durationSeconds, 1) || !validRange(targets.distanceKm) ||
        !validRange(targets.speedKmh) || !validRange(targets.paceSecondsPerKm, 1) ||
        !validRange(targets.inclinePercent) || !validRange(targets.resistance))
        fail("INVALID_METRICS");
}

// Basic representation and tracking-mode compatibility, not a progression
// algorithm and not final workout safety validation. The separate semantic
// policy enforces evidence and the current conservative envelope; callers
// must use the validated recommendation service, not this binding stage.
const core: Record<TrackingType, readonly (keyof Targets)[]> = {
    [TrackingType.WEIGHT_REPS]: ["load", "reps"],
    [TrackingType.REPS]: ["reps"],
    [TrackingType.DURATION]: ["durationSeconds"],
    [TrackingType.WEIGHT_DURATION]: ["load", "durationSeconds"],
    [TrackingType.DURATION_DISTANCE]: ["durationSeconds", "distanceKm"],
    [TrackingType.DURATION_RESISTANCE]: ["durationSeconds", "resistance"],
    [TrackingType.RESISTANCE_REPS]: ["resistance", "reps"],
};

function validateExerciseMetrics(rec: ExerciseRecommendation, exercise: Exercise) {
    const t = rec.targets;
    validateEndurance(t);
    if (!validRange(t.reps, 1) || !validRange(t.load) || !validRange(t.assistanceLevel) ||
        (t.sets !== null && t.sets < 1) || (t.restSeconds !== null && t.restSeconds < 0))
        fail("INVALID_METRICS");

    const bodyweight = exercise.exerciseType === ExerciseType.CALISTHENICS || exercise.equipment === Equipment.BODYWEIGHT;
    const mobility = exercise.exerciseType === ExerciseType.MOBILITY;
    const cardio = exercise.exerciseType === ExerciseType.CARDIO ||
        exercise.trackingType === TrackingType.DURATION_DISTANCE || exercise.trackingType === TrackingType.DURATION_RESISTANCE;
    const allowed = new Set<keyof Targets>([...core[exercise.trackingType], "sets", "restSeconds", "equipmentContextRef"]);
    if (exercise.exerciseType === ExerciseType.CALISTHENICS || mobility) {
        allowed.add("durationSeconds"); allowed.add("reps");
    }
    if (!cardio && !mobility && bodyweight) {
        allowed.add("load"); allowed.add("assistanceLevel");
    }
    if (exercise.trackingType === TrackingType.RESISTANCE_REPS) {
        allowed.add("load"); allowed.add("assistanceLevel"); allowed.add("bandRef");
    }
    if (cardio && allowed.has("durationSeconds")) {
        for (const key of ["distanceKm", "speedKmh", "paceSecondsPerKm", "inclinePercent", "resistance"] as const) allowed.add(key);
    }
    if ((Object.keys(t) as (keyof Targets)[]).some(key => !allowed.has(key) && t[key] !== null)) fail("INVALID_METRICS");
    if (t.load) {
        const { basis, implementCount } = t.load;
        if ((implementCount !== null && implementCount !== 1 && implementCount !== 2) ||
            (basis === WorkoutLoadBasis.DUMBBELL && exercise.equipment !== Equipment.DUMBBELL) ||
            (basis === WorkoutLoadBasis.SIDE && rec.perSide && exercise.equipment === Equipment.SMITH) ||
            (basis === WorkoutLoadBasis.SIDE && !rec.perSide && exercise.equipment !== Equipment.BARBELL && exercise.equipment !== Equipment.EZ_BAR && exercise.equipment !== Equipment.SMITH) ||
            (bodyweight && basis !== WorkoutLoadBasis.ADDED && basis !== WorkoutLoadBasis.ASSISTANCE) ||
            (!bodyweight && basis === WorkoutLoadBasis.ADDED) ||
            (!bodyweight && basis === WorkoutLoadBasis.ASSISTANCE && exercise.trackingType !== TrackingType.RESISTANCE_REPS) ||
            (exercise.trackingType === TrackingType.RESISTANCE_REPS && basis !== WorkoutLoadBasis.ASSISTANCE))
            fail("INVALID_METRICS");
        // A single assistance target must not specify conflicting physical and machine-level readings.
        if (basis === WorkoutLoadBasis.ASSISTANCE && t.assistanceLevel !== null) fail("INVALID_METRICS");
    }
    if (rec.action === "no-target" && Object.values(t).some(v => v !== null)) fail("INVALID_METRICS");
}

function exerciseReferences(exercise: Exercise) {
    const evidence = new Set<string>();
    const equipment = new Set<string>();
    const bands = new Set<string>();
    for (const session of exercise.recent.sessions) {
        for (const occurrence of session.occurrences) {
            if (occurrence.equipmentContext) equipment.add(occurrence.equipmentContext);
        }
        for (const set of session.sets) {
            evidence.add(set.evidence);
            if (set.band) bands.add(set.band);
        }
    }
    for (const group of exercise.lifetime.groups) {
        if (group.equipmentContext) equipment.add(group.equipmentContext);
        if (group.band) bands.add(group.band);
        if (group.first) evidence.add(group.first.evidence);
        evidence.add(group.latest.evidence);
        for (const record of group.records) evidence.add(record.source.evidence);
    }
    return { evidence, equipment, bands };
}

function cardioReferences(group: Cardio | undefined) {
    const refs = new Set<string>();
    if (group) {
        for (const item of group.recent) refs.add(item.evidence);
        for (const item of Object.values(group.records)) if (item) refs.add(item.evidence);
    }
    return refs;
}

function validateEvidence(refs: string[], own: Set<string>, feedback: Set<string>, localOnly: Prepared["localOnly"]) {
    if (refs.some(ref => !Object.hasOwn(localOnly.evidence, ref) || (!own.has(ref) && !feedback.has(ref))))
        fail("INVALID_EVIDENCE");
}

// Require exactly one result per planned option, including repeated exercise
// references in distinct slots and same-type cardio alternatives. The plan and
// all refs come from the owner-scoped builder, not from a client or model.
export function validateWorkoutRecommendation(value: unknown, prepared: Prepared): WorkoutRecommendationOutput {
    const output = parseWorkoutRecommendation(value);
    const p = prepared.providerContext;
    const { upcomingWorkout: workout } = p;
    const exercises = new Map(p.exercises.map(e => [e.ref, e]));
    const indirectRefs = new Map(p.exercises.map(e => [e.ref, exerciseReferences(e)]));
    const feedback = new Set(p.feedback.recent.map(r => r.evidence));
    const desired = new Map(workout.slots.flatMap(slot => slot.options.map(option =>
        [`${slot.slotIndex}:${option.optionIndex}`, option] as const)));
    const desiredCardio = new Map(workout.cardio.map(option => [option.cardioIndex, option]));
    if (output.exercises.length !== desired.size || output.cardio.length !== desiredCardio.size)
        fail("INVALID_TARGET");

    for (const rec of output.exercises) {
        const key = `${rec.slotIndex}:${rec.optionIndex}` as const;
        const option = desired.get(key);
        const exercise = exercises.get(rec.exerciseRef);
        if (!option || !exercise || option.exerciseRef !== rec.exerciseRef ||
            !Object.hasOwn(prepared.localOnly.exercises, rec.exerciseRef) ||
            exercise.trackingType !== rec.trackingType || option.perSide !== rec.perSide)
            fail("INVALID_TARGET");

        desired.delete(key);
        const refs = indirectRefs.get(rec.exerciseRef)!;
        validateEvidence(rec.evidenceRefs, refs.evidence, feedback, prepared.localOnly);
        if ((rec.usesSelfReportedStrength && !exercise.selfReportedStrength) ||
            (rec.targets.equipmentContextRef !== null && !refs.equipment.has(rec.targets.equipmentContextRef)) ||
            (rec.targets.bandRef !== null && !refs.bands.has(rec.targets.bandRef))) fail("INVALID_EVIDENCE");
        validateExerciseMetrics(rec, exercise);
    }

    const modalities = new Map(p.endurance.map(group => [group.type, cardioReferences(group)]));
    for (const rec of output.cardio) {
        const option = desiredCardio.get(rec.cardioIndex);
        if (!option || option.type !== rec.type) fail("INVALID_TARGET");
        desiredCardio.delete(rec.cardioIndex);
        validateEvidence(rec.evidenceRefs, modalities.get(rec.type) ?? new Set(), feedback, prepared.localOnly);
        validateEndurance(rec.targets);
        if (rec.action === "no-target" && Object.values(rec.targets).some(v => v !== null)) fail("INVALID_METRICS");
    }

    // Deterministic plan order, even if the model returned alternatives reordered.
    return {
        ...output,
        exercises: [...output.exercises].sort((a, b) => a.slotIndex - b.slotIndex || a.optionIndex - b.optionIndex),
        cardio: [...output.cardio].sort((a, b) => a.cardioIndex - b.cardioIndex),
    };
}
