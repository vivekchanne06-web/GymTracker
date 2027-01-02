import { Attendance } from "./attendance.ts";
import { Cardio, Muscles, Workload } from "./workload.ts";
import { Performance } from "./performance.ts";
import { context, daysBetween, scan, sessionDate, type Context, type Input } from "./query.ts";
import { change, completed, formulaVersion, performed, round, sessionNormalizer } from "../../utils/analytics.ts";
import { addLocalDays, getWeekBounds } from "../../utils/workoutDate.ts";
import { measurementProgress } from "../bodyMeasurementProgress.service.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";

function series(map: Map<string, Workload>) {
    return [...map]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, bucket]) => ({ period, ...bucket.result() }));
}
function bucket(map: Map<string, Workload>, key: string) {
    const group = map.get(key) ?? new Workload();
    map.set(key, group);
    return group;
}

async function coverage(c: Context, trained: string[]) {
    const id = c.programId ?? c.profile?.activeWorkoutPlanId;
    if (!id || c.cutoff) return null;
    const plan = await WorkoutProgram.findOne({ userId: c.userId, _id: id, schemaVersion: 2 })
        .select("days.muscleGroups version")
        .lean();
    if (!plan) return null;
    return {
        programId: id,
        version: plan.version,
        source: "current-program",
        planned: [...new Set(plan.days.flatMap((d) => d.muscleGroups))].map((name) => ({
            name,
            observed: trained.includes(name),
        })),
    };
}

async function buildTrainingReport(c: Context, includeDetails: boolean) {
    const daily = new Map<string, Workload>(),
        weekly = new Map<string, Workload>(),
        monthly = new Map<string, Workload>();
    const total = new Workload(),
        prior = new Workload(),
        attendance = new Attendance(),
        cardio = new Cardio(),
        muscles = new Muscles();
    const performance = new Performance();
    const byExercise = new Map<string, Workload>();
    const from = c.dates.from!,
        to = c.dates.to!;
    const days = daysBetween(from, to) + 1;
    const previousFrom = addLocalDays(from, -days);
    const scanStart = addLocalDays(from, -(includeDetails ? Math.max(30, days) : days));
    for await (const session of scan({ ...c, dates: { from: scanStart, to } }, includeDetails)) {
        const date = sessionDate(session, c);
        const normalize = sessionNormalizer();
        const exercises = session.exercises.filter((ex) => !c.slug || ex.exerciseSlug === c.slug);
        if (c.slug && !exercises.some((ex) => ex.sets.some(completed))) continue;
        if (includeDetails && (date >= from || session.skipAction === "reschedule")) attendance.add(session, date);
        if (date < previousFrom) continue;
        if (!performed.includes(session.status)) continue;
        if (date < from) {
            prior.add(session, date, exercises, normalize);
            continue;
        }
        for (const group of [
            total,
            bucket(daily, date),
            bucket(weekly, getWeekBounds(date).start),
            bucket(monthly, date.slice(0, 7)),
        ])
            group.add(session, date, exercises, normalize);
        for (const slug of new Set(exercises.map((e) => e.exerciseSlug))) {
            const entries = exercises.filter((e) => e.exerciseSlug === slug);
            if (entries.some((e) => e.sets.some(completed)))
                bucket(byExercise, slug).add(session, date, entries, normalize);
        }
        if (includeDetails) {
            cardio.session(session, date, exercises, !!c.slug);
            for (const ex of exercises) {
                muscles.add(ex, date);
                performance.add(session, ex, date, normalize);
            }
        }
    }
    const current = total.result(),
        previous = prior.result();
    const comparison = {
        from: previousFrom,
        to: addLocalDays(from, -1),
        volume: change(previous.volumeKgReps, current.volumeKgReps),
        trainingDays: change(
            previous.totalWorkouts ? previous.trainingDays : null,
            current.totalWorkouts ? current.trainingDays : null,
        ),
        workingSets: change(
            previous.totalWorkouts ? previous.workingSets : null,
            current.totalWorkouts ? current.workingSets : null,
        ),
        unpausedSeconds: change(previous.unpausedSeconds, current.unpausedSeconds),
    };
    const workouts = {
        ...current,
        byExercise: Array.from(byExercise, ([slug, g]) => {
            const {
                workingSets,
                trainingDays,
                totalWorkouts,
                volumeKgReps,
                workingVolumeKgReps,
                missingVolumeSets,
            } = g.result();
            return {
                slug,
                workingSets,
                trainingDays,
                totalWorkouts,
                volumeKgReps,
                workingVolumeKgReps,
                missingVolumeSets,
            };
        }),
        daysPerWeek: round((7 * current.trainingDays) / days),
        daily: series(daily),
        weekly: series(weekly),
        monthly: series(monthly),
        comparison,
    };
    // The daily series already contains only performed workouts, sorted by local date.
    // Summary routes need no schedule lookup or attendance calendar.
    if (!includeDetails) {
        const last = workouts.daily.filter(({ period }) => period <= c.today).at(-1)?.period;
        return { workouts, daysSinceTraining: last ? daysBetween(last, c.today) : null, details: null };
    }
    const [consistency, distribution] = await Promise.all([
        attendance.result(c), muscles.result(c),
    ]);
    const planCoverage = await coverage(c, distribution.groups.map(m => m.name));
    const profiles = performance.results(c.today);
    const records = profiles.map(({
        slug, mode, equipment, equipmentContextId, side, basis, records, band, implements: count, perSide,
    }) => ({ slug, mode, equipment, equipmentContextId, side, basis, records, band, implements: count, perSide }));
    const endurance = cardio.result();
    return {
        workouts,
        consistency,
        details: {
            cardio: endurance,
            muscles: { ...distribution, planCoverage },
            records: {
                scope: "selected-period",
                exercises: records,
                excludedSets: performance.excludedSets,
                cardio: endurance.modalities.map((m) => ({ modality: m.modality, ...m.records })),
            },
            exerciseTrends: profiles.map(
                ({ slug, mode, equipment, equipmentContextId, basis, side, trend, latest }) => ({
                    slug,
                    mode,
                    equipment,
                    equipmentContextId,
                    basis,
                    side,
                    trend,
                    latest,
                }),
            ),
        },
    };
}

// The dashboard and detailed analytics retain the complete original report.
export async function trainingReport(c: Context) {
    const { workouts, consistency, details } = await buildTrainingReport(c, true);
    if (!details) throw new Error("Detailed report unavailable");
    return { workouts, consistency, ...details };
}

export function goalProgress(
    c: Context,
    report: Awaited<ReturnType<typeof trainingReport>>,
    body: Awaited<ReturnType<typeof measurementProgress>>,
) {
    if (c.cutoff) return null;
    const { workouts, consistency, cardio, muscles, exerciseTrends, records } = report;
    const measurements =
        body && Object.fromEntries(Object.entries(body.metrics).map(([key, value]) => [key, value.change]));
    const attendance = {
        trainingDays: consistency.trainingDays,
        adherencePercent: consistency.adherencePercent,
    };
    const endurance = cardio.modalities.map(({ modality, seconds, distanceKm, paceSecondsPerKm }) => ({
        modality,
        seconds,
        distanceKm,
        paceSecondsPerKm,
    }));
    const weight = body?.weight.change ?? null,
        waist = body?.waist.change ?? null;
    const signals = {
        [FitnessGoal.FAT_LOSS]: { weight, waist, attendance, endurance },
        [FitnessGoal.MUSCLE_GAIN]: {
            measurements,
            exerciseTrends,
            workingVolume: workouts.workingVolumeKgReps,
            muscleFrequency: muscles.groups.map(({ name, trainingDays }) => ({ name, trainingDays })),
        },
        [FitnessGoal.STRENGTH]: { exerciseTrends, records: records.exercises },
        [FitnessGoal.ENDURANCE]: { endurance, records: records.cardio },
        [FitnessGoal.CALISTHENICS]: {
            performance: exerciseTrends.filter(
                (p) => p.equipment === "Bodyweight" || ["added-bodyweight", "assistance"].includes(p.basis),
            ),
        },
        [FitnessGoal.MAINTENANCE]: { weight, waist, attendance, workload: workouts.comparison },
    };
    return (c.profile?.fitnessGoals ?? []).map((goal) => ({ goal, signals: signals[goal] }));
}

export function meta(c: Context) {
    return {
        formulaVersion,
        range: c.dates,
        timezone: c.timezone,
        displayUnits: c.units,
        asOf: c.cutoff ?? null,
        units: { volume: "kg·reps", weight: "kg", duration: "s", distance: "km" },
        assumptions: [
            "completed and partial sessions",
            "start local date",
            "working sets exclude warm-up, drop, back-off and failure",
        ],
    };
}

export const sections = [
    "workouts",
    "workload",
    "volume",
    "muscle-groups",
    "personal-records",
    "consistency",
    "cardio",
    "goals",
] as const;
// Without a requested period, stream all eligible history for lifetime records.
// Avoid constructing a multi-year daily calendar or a complete workout array.
async function lifetimeRecords(c: Context) {
    const performance = new Performance();
    const cardio = new Cardio();
    for await (const session of scan(c)) {
        const date = sessionDate(session, c);
        const entries = session.exercises.filter((e) => !c.slug || e.exerciseSlug === c.slug);
        for (const ex of entries) performance.add(session, ex, date);
        cardio.session(session, date, entries, !!c.slug);
    }
    const exercises = performance
        .results(c.today)
        .map(
            ({
                slug,
                mode,
                equipment,
                equipmentContextId,
                side,
                basis,
                records,
                band,
                implements: count,
                perSide,
            }) => ({
                slug,
                mode,
                equipment,
                equipmentContextId,
                side,
                basis,
                records,
                band,
                implements: count,
                perSide,
            }),
        );
    return {
        scope: "lifetime",
        exercises,
        excludedSets: performance.excludedSets,
        cardio: cardio.result().modalities.map((m) => ({ modality: m.modality, ...m.records })),
    };
}

export async function getAnalytics(userId: string, section: (typeof sections)[number], input: Input = {}) {
    if (section === "personal-records" && !input.range && !input.from && !input.to) {
        const c = await context(userId, input, "lifetime");
        return { ...meta(c), result: await lifetimeRecords(c) };
    }
    const c = await context(userId, input);
    // These endpoints never expose PRs, muscle attribution, cardio or goals.
    if (section === "workouts" || section === "workload" || section === "volume") {
        const { workouts, daysSinceTraining } = await buildTrainingReport(c, false);
        return { ...meta(c), result: section === "workload"
            ? { ...workouts, daysSinceTraining }
            : workouts };
    }
    const [r, body] = await Promise.all([
        trainingReport(c),
        section === "goals" ? measurementProgress(c) : null,
    ]);
    const value = {
        "muscle-groups": r.muscles,
        "personal-records": r.records,
        consistency: r.consistency,
        cardio: r.cardio,
        goals: section === "goals" ? goalProgress(c, r, body) : null,
    };
    return { ...meta(c), result: value[section] };
}
