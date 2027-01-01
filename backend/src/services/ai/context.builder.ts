import { parsePlannedLoadProgression, compatibleLoadProgression } from "../../validators/loadProgression.validator.ts";
import type { IWorkoutExerciseOption } from "../../types/workoutPlan.types.ts";
import type { getProfile } from "../profile.service.ts";
import { resolveUpcomingAIWorkout, AIContextError } from "./workoutTarget.ts";
export { AIContextError } from "./workoutTarget.ts";
import { getExercisesBySlugs } from "../exercise.service.ts";
import { getExerciseHistory } from "../analytics/history.ts";
import { getStrengthProfileSummary } from "../analytics/performance.ts";
import { getLinkedRecommendationOutcome } from "./recommendationOutcome.service.ts";
import { getRecentPerformedWorkoutFeedback } from "../workoutHistory.service.ts";
import { getLatestBodyMeasurement } from "../bodyMeasurement.service.ts";
import { context, daysBetween, scan, sessionDate } from "../analytics/query.ts";
import { Cardio } from "../analytics/workload.ts";
import { Equipment, ExerciseType, type IExercise } from "../../types/exercise.types.ts";
import { compatiblePreviousStrength } from "../../validators/previousStrength.validator.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import { formulaVersion, observed, working } from "../../utils/analytics.ts";
import { WorkoutStatus } from "../../types/workoutSession.types.ts";
import { getLocalDate, isLocalDate } from "../../utils/workoutDate.ts";

export const AI_CONTEXT_VERSION = "fixed-recent-lifetime-v5";
export const AI_CONTEXT_LIMITS = {
    recentSessions: 5,
    linkedFeedbackSessions: 3,
    linkedFeedbackRowsPerSession: 4,
    workingSetsPerSession: 6,
    lifetimeGroups: 3,
    workoutSlots: 20,
    exerciseOptions: 40,
    distinctExercises: 24,
    cardioOptions: 8,
    // A transport-size guard, not a token budget. Final model budgeting is separate.
    bytes: 64 * 1024,
} as const;

type History = Awaited<ReturnType<typeof getExerciseHistory>>;
type Strength = Awaited<ReturnType<typeof getStrengthProfileSummary>>;
type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;
type Group = Strength["profiles"][number];
type Point = NonNullable<Group["first"]>;

export type EvidenceSource = {
    sessionId: string;
    revision: number | null;
    exerciseSlug?: string;
    exerciseId?: string;
    exerciseIndex?: number;
    matchingOccurrence?: number;
    setId?: string;
    setNumber?: number;
    cardioIndex?: number;
    side?: string;
};

// All mappings stay on the backend. Only the explicitly projected providerContext
// may be eligible for external processing, after the separate consent/safety gates.
class References {
    readonly evidence: Record<string, EvidenceSource> = {};
    private evidenceKeys = new Map<string, string>();
    private equipmentKeys = new Map<string, string>();
    private bandKeys = new Map<string, string>();

    source(source: EvidenceSource) {
        const key = JSON.stringify(source);
        const existing = this.evidenceKeys.get(key);
        if (existing) return existing;
        const ref = "ev" + (this.evidenceKeys.size + 1);
        this.evidenceKeys.set(key, ref);
        this.evidence[ref] = source;
        return ref;
    }

    equipment(value?: string) {
        if (!value) return null;
        if (!this.equipmentKeys.has(value)) this.equipmentKeys.set(value, "equipment" + (this.equipmentKeys.size + 1));
        return this.equipmentKeys.get(value)!;
    }

    localEquipmentBindings() {
        return Object.fromEntries([...this.equipmentKeys].map(([value, ref]) => [ref, value]));
    }

    localBandBindings() {
        return Object.fromEntries([...this.bandKeys].map(([value, ref]) => [ref, value]));
    }

    band(value?: string) {
        if (!value) return null;
        if (!this.bandKeys.has(value)) this.bandKeys.set(value, "band" + (this.bandKeys.size + 1));
        return this.bandKeys.get(value)!;
    }
}

const numberOrNull = (v: unknown) => observed(v) ? v : null;
const optionalNumber = (v: unknown) => observed(v) ? v : undefined;
const idOrUndefined = (v: unknown) => v == null ? undefined : String(v);
const dayAge = (date: string, today: string) => isLocalDate(date) ? daysBetween(date, today) : null;
const knownEquipment = (value: unknown) =>
    Object.values(Equipment).find((item) => typeof value === "string" && item.toLowerCase() === value.trim().toLowerCase()) ?? null;

// Profile strings are arbitrary user input. Do not forward unrestricted profile
// text, notes, names, contact information or potential prompt injection.
function profileContext(profile: Profile, today: string, zone: string) {
    const labels = ["beginner", "intermediate", "advanced", "experienced", "complete beginner", "new"];
    const trainingExperience = profile.trainingExperience?.trim().toLowerCase();
    const availableEquipment = [...new Set(profile.availableEquipment.map(knownEquipment).filter((v) => v !== null))];
    return {
        source: "self-reported-profile" as const,
        goals: profile.fitnessGoals.filter((v) => Object.values(FitnessGoal).includes(v)),
        trainingExperience: trainingExperience && labels.includes(trainingExperience) ? trainingExperience : null,
        trainingExperienceProvided: !!trainingExperience,
        previousStrengthProvided: !!profile.previousStrength?.trim() || !!profile.previousStrengthEntries?.length,
        structuredPreviousStrengthProvided: !!profile.previousStrengthEntries?.length,
        trainingPreferencesProvided: !!profile.trainingPreferences?.trim(),
        routineProvided: !!profile.existingRoutine?.trim(),
        // Legacy free-form previous strength is never transmitted.
        availableEquipment,
        equipmentListProvided: profile.availableEquipment.length > 0,
        unrecognizedEquipmentEntries: profile.availableEquipment.filter((v) => !knownEquipment(v)).length,
        trainingDaysPerWeek: numberOrNull(profile.trainingDaysPerWeek),
        trainingAgeDays: profile.trainingStartedAt
            ? dayAge(getLocalDate(zone, profile.trainingStartedAt), today)
            : null,
        restDays: profile.preferences.restDays,
        defaultRestSeconds: numberOrNull(profile.preferences.defaultRestSeconds),
        displayUnits: profile.preferences.units,
    };
}

function plannedProgression(option: IWorkoutExerciseOption, exercise: IExercise, refs: References) {
    try {
        const p = parsePlannedLoadProgression(option.loadProgression);
        if (!p || !compatibleLoadProgression(p, exercise, option.perSide)) return null;
        return {
            source: "owner-declared-equipment" as const,
            equipmentContextRef: refs.equipment(p.equipmentContextId)!,
            unit: p.unit, basis: p.basis, implementCount: p.implementCount,
            increment: p.increment, maxLoad: p.maxLoad,
        };
    } catch {
        // Historical or bypassed-invalid plan documents cannot authorize a load.
        return null;
    }
}

function selfReportedStrength(profile: Profile, exercise: IExercise, today: string) {
    const entry = profile.previousStrengthEntries?.find(e => e.exerciseSlug === exercise.slug);
    const compatible = entry && compatiblePreviousStrength(entry, exercise, today);
    if (!compatible) return null;
    return {
        source: "self-reported" as const,
        verified: false as const,
        daysAgo: compatible.performedOn ? dayAge(compatible.performedOn, today) : null,
        rawWeight: compatible.weight ?? null, loadUnit: compatible.loadUnit ?? null, loadBasis: compatible.loadBasis ?? null,
        reps: compatible.reps ?? null, seconds: compatible.durationSeconds ?? null,
        distanceKm: compatible.distanceKm ?? null, resistance: compatible.resistance ?? null,
        perSideExercise: compatible.perSide,
        // The report does not establish which machine, implement count or side was used.
        equipmentContextKnown: false, sideKnown: false,
    };
}

function pointContext(point: Point, slug: string, refs: References, today: string) {
    return {
        evidence: refs.source({
            sessionId: String(point.sessionId), revision: point.revision,
            exerciseSlug: slug, exerciseId: idOrUndefined(point.exerciseId), exerciseIndex: point.exerciseIndex,
            setId: idOrUndefined(point.setId), setNumber: point.setNumber, side: point.side ?? undefined,
        }),
        daysAgo: dayAge(point.date, today),
        kg: point.kg, reps: point.reps, seconds: point.seconds,
        assistanceKg: point.assistanceKg, distanceKm: optionalNumber(point.distance),
        resistance: optionalNumber(point.resistance), assistanceLevel: optionalNumber(point.assistanceLevel),
        rawWeight: optionalNumber(point.rawWeight), loadUnit: point.loadUnit,
        estimated1RMKg: point.estimated1RMKg,
        rpe: optionalNumber(point.rpe), rir: optionalNumber(point.rir), restSeconds: optionalNumber(point.rest),
    };
}

// A small explicit subset of lifetime PRs, not the potentially 500 per-load records.
const recordKeys = ["maxWeight", "maxReps", "maxDurationSeconds", "maxVolume",
    "maxDistanceKm", "estimated1RMKg", "maxResistance", "paceSecondsPerKm"] as const;

function lifetimeContext(strength: Strength, exercise: IExercise, refs: References, today: string) {
    const compatible = strength.profiles.filter((g) => g.mode === exercise.trackingType && g.equipment === exercise.equipment)
        .sort((a, b) => b.latest.date.localeCompare(a.latest.date) || b.historicalSessions - a.historicalSessions);
    return {
        source: "calculated-lifetime-analytics" as const,
        scope: strength.recordScope,
        totalWorkouts: strength.totalWorkouts,
        excludedSets: strength.excludedSets,
        availability: strength.availability,
        compatibleGroupCount: compatible.length,
        omittedGroupCount: strength.profiles.length - Math.min(compatible.length, AI_CONTEXT_LIMITS.lifetimeGroups),
        groups: compatible.slice(0, AI_CONTEXT_LIMITS.lifetimeGroups).map((g) => ({
            // Keep load basis, equipment and sides distinct; no cross-group comparisons.
            equipmentContext: refs.equipment(g.equipmentContextId),
            basis: g.basis, perSide: g.perSide, side: g.side,
            implementCount: g.implements ?? null, band: refs.band(g.band),
            historicalSessions: g.historicalSessions, trainingDays: g.trainingDays, workingSets: g.workingSets,
            ageDays: g.ageDays, sufficiency: g.sufficiency,
            first: g.first ? pointContext(g.first, exercise.slug, refs, today) : null,
            latest: pointContext(g.latest, exercise.slug, refs, today),
            workingVolumeKgReps: g.workingVolume, averageRpe: g.averageRpe, averageRir: g.averageRir,
            averageRestSeconds: g.averageRestSeconds, completeness: g.completeness, trend: g.trend,
            records: recordKeys.flatMap((key) => {
                const record = g.records[key];
                return record ? [{ metric: key, value: record.value, source: pointContext(record.source, exercise.slug, refs, today) }] : [];
            }),
        })),
    };
}

function recentContext(history: History, exercise: IExercise, refs: References, today: string, zone: string) {
    return {
        source: "recorded-working-sets" as const,
        olderSessionsAvailable: !!history.nextCursor,
        sessions: history.sessions.slice(0, AI_CONTEXT_LIMITS.recentSessions).map((session) => {
            const entries = session.exercises.flatMap((ex, occurrence) =>
                ex.exerciseSlug !== exercise.slug ? [] : ex.sets.filter(working).map((set) => ({ ex, occurrence, set }))
            );
            const selected = entries.slice(0, AI_CONTEXT_LIMITS.workingSetsPerSession);
            const occurrences = [...new Set(selected.map((item) => item.occurrence))].map((occurrence) => {
                const ex = session.exercises[occurrence];
                return {
                    index: occurrence, trackingType: ex.trackingType, equipment: ex.equipment ?? null,
                    equipmentContext: refs.equipment(ex.equipmentContextId),
                    metadataMatchesCatalog: ex.trackingType === exercise.trackingType && ex.equipment === exercise.equipment,
                    perSide: ex.perSide, wasSubstitution: !!ex.replacedExerciseSlug,
                };
            });
            return {
                daysAgo: dayAge(session.localDate ?? getLocalDate(session.timezone ?? zone, session.startedAt), today),
                status: session.status,
                omittedWorkingSets: entries.length - selected.length,
                occurrences,
                sets: selected.map(({ ex, occurrence, set }) => ({
                    evidence: refs.source({
                        sessionId: String(session._id), revision: session.revision,
                        exerciseSlug: exercise.slug, exerciseId: idOrUndefined(ex.exerciseId),
                        matchingOccurrence: occurrence, setId: idOrUndefined(set.setId), setNumber: set.setNumber,
                    }),
                    occurrenceIndex: occurrence,
                    basis: set.normalized?.basis ?? null,
                    comparableWithinContext: set.normalized?.comparable ?? false,
                    implementCount: set.implementCount, band: refs.band(set.band) ?? undefined,
                    unitAssumption: set.normalized?.unitAssumption ?? undefined,
                    symmetricSidesAssumed: set.normalized?.symmetricSidesAssumed || undefined,
                    // Keep original readings and side pairs; omit only unobserved/inapplicable optional fields.
                    rawWeight: optionalNumber(set.weight), loadUnit: set.loadUnit,
                    rawLeftWeight: optionalNumber(set.left?.weight), rawRightWeight: optionalNumber(set.right?.weight),
                    bodyweightKg: optionalNumber(set.bodyweight), additionalWeightKg: optionalNumber(set.additionalWeight == null ? undefined : set.additionalWeight * (set.loadUnit === "lb" ? 0.45359237 : 1)),
                    equipmentWeight: optionalNumber(set.equipmentWeight),
                    samples: (set.normalized?.samples ?? []).map((sample) => ({
                        side: sample.side ?? undefined, kg: optionalNumber(sample.kg),
                        reps: optionalNumber(sample.reps), seconds: optionalNumber(sample.seconds),
                        volume: optionalNumber(sample.volume), estimated1RMKg: optionalNumber(sample.estimated1RMKg),
                        assistanceKg: optionalNumber(sample.assistanceKg),
                    })),
                    distanceKm: optionalNumber(set.distance), speedKmh: optionalNumber(set.speed),
                    inclinePercent: optionalNumber(set.incline), resistance: optionalNumber(set.resistance),
                    assistanceLevel: optionalNumber(set.assistanceLevel),
                    rpe: numberOrNull(set.rpe), rir: numberOrNull(set.rir), restSeconds: numberOrNull(set.actualRestSeconds),
                })),
            };
        }),
    };
}

async function cardioContext(userId: string, plannedTypes: string[], refs: References, today: string, profile: Profile) {
    if (!plannedTypes.length) return [];
    // Existing lifetime scan and cardio analytics: do not conflate separately logged
    // routines with catalog cardio exercises (which use the exercise-specific section).
    const c = await context(userId, {}, "lifetime", profile);
    const cardio = new Cardio();
    for await (const session of scan(c)) cardio.session(session, sessionDate(session, c), [], false);
    const modalities = cardio.result().modalities;
    return [...new Set(plannedTypes)].map((type) => {
        const group = modalities.find((g) => g.modality === type);
        const segment = (s: NonNullable<typeof group>["history"][number]) => ({
            evidence: refs.source({ sessionId: s.sessionId, revision: s.revision ?? null, cardioIndex: s.index }),
            daysAgo: dayAge(s.date, today), seconds: s.seconds, distanceKm: numberOrNull(s.distance),
            speedKmh: numberOrNull(s.speed), inclinePercent: numberOrNull(s.incline), resistance: numberOrNull(s.resistance),
        });
        return {
            type, scope: "lifetime" as const, segments: group?.segments ?? 0, trainingDays: group?.trainingDays ?? 0,
            totalSeconds: group?.seconds ?? null, totalDistanceKm: group?.distanceKm ?? null,
            averageSpeedKmh: group?.averageSpeedKmh ?? null, paceSecondsPerKm: group?.paceSecondsPerKm ?? null,
            recent: group?.history.slice(-AI_CONTEXT_LIMITS.recentSessions).reverse().map(segment) ?? [],
            records: group ? Object.fromEntries(Object.entries(group.records).map(([k, v]) => [k, v ? segment(v) : null])) : {},
            olderSegmentsAvailable: (group?.segments ?? 0) > AI_CONTEXT_LIMITS.recentSessions,
        };
    });
}

async function recentFeedback(userId: string, refs: References, exerciseRefs: Map<string, string>,
    plannedTypes: string[], today: string, zone: string) {
    const { workouts } = await getRecentPerformedWorkoutFeedback(userId, AI_CONTEXT_LIMITS.recentSessions);
    const recent = workouts.map((s) => ({
        // The AI-only internal history projection includes the stored revision.
        // Legacy records without one retain null rather than inventing a revision.
        evidence: refs.source({ sessionId: String(s._id), revision: Number.isSafeInteger(s.__v) && s.__v >= 0 ? s.__v : null }),
        daysAgo: dayAge(s.localDate ?? getLocalDate(s.timezone ?? zone, s.startedAt), today),
        status: s.status,
        unstructuredFeedbackPresent: !!(s.notes?.trim() || s.feedback?.notes?.trim() || s.feedback?.discomfort?.some((item) => item.notes?.trim())),
        fatigue: numberOrNull(s.feedback?.fatigue), energy: numberOrNull(s.feedback?.energy),
        difficulty: numberOrNull(s.feedback?.difficulty), completionPercent: numberOrNull(s.feedback?.completionPercent),
        discomfort: (s.feedback?.discomfort ?? []).map((d) => ({
            exerciseRef: exerciseRefs.get(d.exerciseSlug) ?? null,
            severity: d.severity,
        })),
    }));
    // Reuse the fixed recent performed sessions, never scan recommendation history
    // or invent associations for old unlinked records. No raw text, IDs, earlier
    // pseudonyms or response prose enter the next provider request.
    const previousRecommendations = [];
    for (const session of workouts.filter(s => s.aiRecommendationLink).slice(0, AI_CONTEXT_LIMITS.linkedFeedbackSessions)) {
        const outcome = await getLinkedRecommendationOutcome(userId, String(session._id));
        if (!outcome || outcome.sessionRevision !== session.__v ||
            (outcome.status !== WorkoutStatus.COMPLETED && outcome.status !== WorkoutStatus.PARTIAL)) continue;
        const rows = [];
        for (const r of outcome.recommendedExercises) {
            const exerciseRef = exerciseRefs.get(r.exerciseSlug);
            if (!exerciseRef) continue;
            const actual = outcome.exercises.find(e => e.slotIndex === r.slotIndex && e.matchedOptionIndexes.includes(r.optionIndex));
            const decision = outcome.decisions.find(d => d.target.kind === "exercise" &&
                d.target.slotIndex === r.slotIndex && d.target.optionIndex === r.optionIndex);
            if (!actual && !decision) continue;
            const { equipmentContextRef: _equipment, bandRef: _band, ...targets } = r.targets;
            rows.push({
                kind: "exercise" as const, exerciseRef, trackingType: r.trackingType, perSide: r.perSide,
                action: r.action, targets,
                decision: decision ? { action: decision.action, selected: decision.selected, manualTargets: decision.manualTargets ?? null } : null,
                actual: actual ? { workingSetCount: actual.workingSets.length, skipped: actual.skipped,
                    // Actual loads/reps already appear in recorded exercise history;
                    // never use the previous recommendation as numerical evidence.
                    firstRecordedReps: actual.workingSets[0]?.reps ?? null,
                    firstRecordedDurationSeconds: actual.workingSets[0]?.durationSeconds ?? null } : null,
            });
        }
        for (const r of outcome.recommendedCardio) {
            if (!plannedTypes.includes(r.type)) continue;
            // Separate cardio has only modality-level matching. Don't claim an
            // exact outcome when multiple options of that modality exist.
            const actual = outcome.cardio.find(c => c.matchedCardioIndexes.length === 1 && c.matchedCardioIndexes.includes(r.cardioIndex));
            const decision = outcome.decisions.find(d => d.target.kind === "cardio" && d.target.cardioIndex === r.cardioIndex);
            if (!actual && !decision) continue;
            rows.push({ kind: "cardio" as const, type: r.type, action: r.action, targets: r.targets,
                decision: decision ? { action: decision.action, selected: decision.selected, manualTargets: decision.manualTargets ?? null } : null,
                actual: actual ? { matchBasis: "modality-only" as const, durationSeconds: actual.durationSeconds,
                    distanceKm: actual.distanceKm } : null });
        }
        if (rows.length) previousRecommendations.push({
            source: "historical-suggestions-and-linked-outcomes" as const,
            outcomeEvidence: refs.source({ sessionId: String(session._id), revision: outcome.sessionRevision }),
            daysAgo: dayAge(session.localDate ?? getLocalDate(session.timezone ?? zone, session.startedAt), today),
            status: outcome.status, rows: rows.slice(0, AI_CONTEXT_LIMITS.linkedFeedbackRowsPerSession),
            omittedRows: Math.max(0, rows.length - AI_CONTEXT_LIMITS.linkedFeedbackRowsPerSession),
        });
    }
    return { recent, previousRecommendations, daysSinceLastRecordedWorkout: recent[0]?.daysAgo ?? null };
}

// Only an authenticated, server-derived owner can call this internal builder.
// No client-supplied slugs or plan IDs, database writes, API calls or routes here.
export async function buildUpcomingWorkoutContext(userId: string, now = new Date()) {
    try {
        const { profile, current, next, target } = await resolveUpcomingAIWorkout(userId, now);

        const day = next.day;
        const options = day.exercises.flatMap((slot) => slot.options);
        const slugs = [...new Set(options.map((o) => o.exerciseSlug))];
        const cardio = day.cardio?.options ?? [];
        if (day.exercises.length > AI_CONTEXT_LIMITS.workoutSlots || options.length > AI_CONTEXT_LIMITS.exerciseOptions ||
            slugs.length > AI_CONTEXT_LIMITS.distinctExercises || cardio.length > AI_CONTEXT_LIMITS.cardioOptions)
            throw new AIContextError("CONTEXT_TOO_LARGE");
        const catalog = await getExercisesBySlugs(userId, slugs);
        const bySlug = new Map(catalog.map((e) => [e.slug, e]));
        if (slugs.some((slug) => !bySlug.has(slug))) throw new AIContextError("EXERCISE_UNAVAILABLE");

        const refs = new References();
        const exerciseRefs = new Map(slugs.map((slug, i) => [slug, "exercise" + (i + 1)]));
        const exercises = [];
        // Fixed work bounds and sequential exercise batches; do not launch an
        // unbounded number of lifetime DB scans on one request.
        for (const slug of slugs) {
            const exercise = bySlug.get(slug)!;
            const [recent, strength] = await Promise.all([
                getExerciseHistory(userId, slug, { workingOnly: "true", limit: String(AI_CONTEXT_LIMITS.recentSessions), order: "desc" }, profile),
                getStrengthProfileSummary(userId, slug, profile),
            ]);
            exercises.push({
                ref: exerciseRefs.get(slug)!,
                name: slug.startsWith("custom-") ? null : exercise.name,
                customExercise: slug.startsWith("custom-"),
                trackingType: exercise.trackingType, equipment: exercise.equipment,
                exerciseType: exercise.exerciseType, primaryMuscles: exercise.primaryMuscles,
                secondaryMuscles: exercise.secondaryMuscles, movementPattern: exercise.movementPattern ?? null,
                difficulty: exercise.difficulty ?? null,
                alternativeRefs: (exercise.alternatives ?? []).filter(slug => exerciseRefs.has(slug) &&
                    bySlug.get(slug)?.trackingType === exercise.trackingType &&
                    bySlug.get(slug)?.perSide === exercise.perSide &&
                    bySlug.get(slug)?.category === exercise.category &&
                    !!exercise.movementPattern && bySlug.get(slug)?.movementPattern === exercise.movementPattern &&
                    bySlug.get(slug)?.primaryMuscles.some(m => exercise.primaryMuscles.includes(m))).map(slug => exerciseRefs.get(slug)!),
                loadConvention: exercise.equipment === Equipment.DUMBBELL ? "per dumbbell with implement count" :
                    exercise.equipment === Equipment.SMITH ? "device total or per side with known starting resistance" :
                    exercise.equipment === Equipment.LANDMINE ? "plates on loaded end only" :
                    exercise.equipment === Equipment.PLATE_LOADED ? "total plates on working levers" :
                    exercise.slug.startsWith("weighted-") ? "added-bodyweight" :
                    exercise.slug.includes("assisted-") ? "assistance" :
                    [Equipment.MACHINE, Equipment.SELECTORIZED, Equipment.CABLE].includes(exercise.equipment)
                        ? "device setting" : exercise.trackingType.includes("Weight") ? "total external" : null,
                selfReportedStrength: selfReportedStrength(profile, exercise, current.date),
                recent: recentContext(recent, exercise, refs, current.date, current.timezone),
                lifetime: lifetimeContext(strength, exercise, refs, current.date),
            });
        }
        const feedback = await recentFeedback(userId, refs, exerciseRefs, cardio.map(o => o.type), current.date, current.timezone);
        const endurance = await cardioContext(userId, cardio.map((o) => o.type), refs, current.date, profile);
        const needsBodyweight = catalog.some((e) => e.equipment === Equipment.BODYWEIGHT || e.exerciseType === ExerciseType.CALISTHENICS);
        const measurement = needsBodyweight ? await getLatestBodyMeasurement(userId) : null;
        const providerContext = {
            contextVersion: AI_CONTEXT_VERSION,
            analyticsVersion: formulaVersion,
            normalizedUnits: { load: "kg", duration: "seconds", distance: "km", speed: "km/h", volume: "kg.reps" },
            missingMetrics: "Null or omitted metrics are unknown or inapplicable, not zero.",
            profile: profileContext(profile, current.date, current.timezone),
            latestBodyweight: measurement && observed(measurement.weight)
                ? { kg: measurement.weight, daysAgo: dayAge(getLocalDate(current.timezone, measurement.date), current.date), source: "recorded-measurement" }
                : null,
            upcomingWorkout: {
                inDays: daysBetween(current.date, next.date),
                scheduleMode: current.program.schedule.mode,
                muscles: day.muscleGroups,
                slots: day.exercises.map((slot, index) => ({
                    slotIndex: index, sets: slot.sets, warmupSets: slot.warmupSets ?? 0,
                    options: slot.options.map((o, optionIndex) => ({
                        optionIndex, exerciseRef: exerciseRefs.get(o.exerciseSlug)!,
                        minReps: o.minReps ?? null, maxReps: o.maxReps ?? null,
                        minDurationSeconds: o.minDuration ?? null, maxDurationSeconds: o.maxDuration ?? null,
                        restSeconds: o.restSeconds, perSide: o.perSide,
                        // Legacy plan targets do not store a load unit/basis; do not infer one.
                        targetWeight: o.targetWeight ?? null, targetWeightUnit: null,
                        targetDistance: o.targetDistance ?? null, targetResistance: o.targetResistance ?? null,
                        loadProgression: plannedProgression(o, bySlug.get(o.exerciseSlug)!, refs),
                    })),
                })),
                cardio: cardio.map((o, cardioIndex) => ({
                    cardioIndex, type: o.type, intensity: o.intensity, durationMinutes: o.durationMinutes ?? null,
                    speedKmh: o.speed ?? null, inclinePercent: o.incline ?? null, resistance: o.resistance ?? null,
                })),
            },
            feedback,
            exercises,
            endurance,
        };
        const bytes = Buffer.byteLength(JSON.stringify(providerContext));
        if (bytes > AI_CONTEXT_LIMITS.bytes) throw new AIContextError("CONTEXT_TOO_LARGE");
        return {
            providerContext,
            localOnly: {
                target,
                exercises: Object.fromEntries([...exerciseRefs].map(([slug, ref]) => [ref, slug])),
                evidence: refs.evidence,
                equipment: refs.localEquipmentBindings(),
                bands: refs.localBandBindings(),
                bytes,
            },
        };
    } catch (error) {
        if (error instanceof AIContextError) throw error;
        // Never leak DB error detail or user data in an AI failure.
        throw new AIContextError("CONTEXT_UNAVAILABLE");
    }
}
