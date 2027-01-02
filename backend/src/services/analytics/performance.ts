import { TrackingType } from "../../types/exercise.types.ts";
import type { IWorkoutSessionExercise, IWorkoutSet } from "../../types/workoutSession.types.ts";
import {
    change,
    formulaVersion,
    normalizeSet,
    observed,
    round,
    sessionNormalizer,
    Sample,
    working,
} from "../../utils/analytics.ts";
import { context, daysBetween, scan, sessionDate, type Context, type Input, type Session, type AnalyticsProfileSnapshot } from "./query.ts";

function point(
    s: Session,
    ex: IWorkoutSessionExercise,
    set: IWorkoutSet,
    date: string,
    sample: ReturnType<typeof normalizeSet>["samples"][number],
) {
    return {
        sessionId: s._id,
        revision: s.__v ?? null,
        exerciseId: ex.exerciseId ?? null,
        exerciseIndex: s.exercises.indexOf(ex),
        setId: set.setId ?? null,
        setNumber: set.setNumber,
        date,
        performedAt: set.completedAt ?? s.startedAt,
        ...sample,
        rpe: set.rpe,
        rir: set.rir,
        rest: set.actualRestSeconds,
        distance: set.distance,
        speed: set.speed,
        incline: set.incline,
        resistance: set.resistance,
        assistanceLevel: set.assistanceLevel,
        rawWeight: (sample.side ? set[sample.side]?.weight : undefined) ?? set.weight ?? set.additionalWeight,
        loadUnit: set.loadUnit ?? "kg",
    };
}
type Point = ReturnType<typeof point>;
type Best = { value: number; source: Point };
type Identity = {
    slug: string;
    mode: TrackingType;
    equipment?: string;
    equipmentContextId?: string;
    basis: string;
    perSide: boolean;
    side: string | null;
    implements?: number;
    band?: string;
};

function series(identity: Identity) {
    return {
        identity,
        sessions: 0,
        sets: 0,
        first: null as Point | null,
        latest: null as Point | null,
        recent: [] as Point[],
        records: new Map<string, Best>(),
        volume: new Sample(),
        rpe: new Sample(),
        rir: new Sample(),
        rest: new Sample(),
        completeLoads: 0,
        lastSession: "",
        lastDay: "",
        dates: new Set<string>(),
        sessionVolume: new Sample(),
        dayPeaks: [] as Point[],
    };
}
type Series = ReturnType<typeof series>;

function record(group: Series, key: string, value: number | null | undefined, source: Point, lower = false) {
    if (!observed(value)) return;
    const old = group.records.get(key);
    if (old && (lower ? value >= old.value : value <= old.value)) return;
    if (!old && group.records.size >= 500) throw new Error("Invalid record scope, narrow the dates");
    group.records.set(key, { value, source });
}

export function sufficiency(sessions: number, age: number | null) {
    if (!sessions) return "NO_DATA";
    if (age !== null && age > 90) return "STALE_HISTORY";
    return sessions >= 6 ? "ESTABLISHED_HISTORY" : sessions >= 3 ? "SUFFICIENT_INITIAL_DATA" : "LIMITED_DATA";
}

function summarize(g: Series, today: string) {
    const latest = g.latest!;
    const ageDays = daysBetween(latest.date, today);
    const recentReps = g.recent.flatMap((p) => (p.reps === null ? [] : [p.reps]));
    const last = g.dayPeaks.at(-1)!;
    const prev = g.dayPeaks.at(-2);
    const staleGap = prev && daysBetween(prev.date, last.date) > 90;
    const trend = (field: "kg" | "reps" | "estimated1RMKg" | "seconds" | "assistanceKg") =>
        change(!prev || staleGap ? null : prev[field], last[field]);
    return {
        ...g.identity,
        historicalSessions: g.sessions,
        trainingDays: g.dates.size,
        workingSets: g.sets,
        first: g.first,
        latest,
        ageDays,
        sufficiency: sufficiency(g.sessions, ageDays),
        recentWorkingSets: g.recent,
        recentRepetitionRange: recentReps.length ? [Math.min(...recentReps), Math.max(...recentReps)] : null,
        records: Object.fromEntries(g.records),
        bestComparableSet:
            g.records.get("maxWeight")?.source ??
            g.records.get("maxReps")?.source ??
            g.records.get("maxDurationSeconds")?.source ??
            null,
        workingVolume: g.volume.total,
        averageRpe: g.rpe.mean,
        averageRir: g.rir.mean,
        averageRestSeconds: g.rest.mean,
        completeness: { rpe: g.rpe.count, rir: g.rir.count, rest: g.rest.count, knownLoads: g.completeLoads },
        trend: {
            weight: trend("kg"),
            reps: trend("reps"),
            estimated1RM: trend("estimated1RMKg"),
            duration: trend("seconds"),
            assistance: trend("assistanceKg"),
        },
        recentDailyPeaks: g.dayPeaks,
    };
}

// Feed sessions in stable chronological order. Retain winning sources and bounded recent observations.
export class Performance {
    private groups = new Map<string, Series>();
    excludedSets = 0;
    add(s: Session, ex: IWorkoutSessionExercise, date: string, normalize = normalizeSet) {
        for (const set of ex.sets) {
            if (!working(set)) continue;
            const n = normalize(ex, set);
            if (!n.comparable || n.volumeStatus === "missing") {
                this.excludedSets++;
                continue;
            }
            for (const sample of n.samples) {
                const p = point(s, ex, set, date, sample);
                if (!(p.reps || p.seconds)) continue;
                if (
                    ex.trackingType === TrackingType.WEIGHT_REPS &&
                    (!p.reps || (p.kg === null && n.basis !== "assistance"))
                )
                    continue;
                const identity = {
                    slug: ex.exerciseSlug,
                    mode: ex.trackingType,
                    equipment: ex.equipment,
                    equipmentContextId: ex.equipmentContextId,
                    basis: n.basis,
                    perSide: ex.perSide,
                    side: p.side,
                    implements: set.implementCount,
                    band: set.band,
                };
                const key = JSON.stringify(identity);
                const g = this.groups.get(key) ?? series(identity);
                this.groups.set(key, g);
                if (this.groups.size > 500)
                    throw new Error("Invalid analytics scope, narrow the dates or exercise");
                if (g.lastSession !== String(s._id)) {
                    g.lastSession = String(s._id);
                    g.sessions++;
                    g.sessionVolume = new Sample();
                }
                g.sets++;
                g.first ??= p;
                g.latest = p;
                g.recent.push(p);
                if (g.recent.length > 10) g.recent.shift();
                if (g.lastDay !== date) {
                    g.lastDay = date;
                    g.dates.add(date);
                    g.dayPeaks.push(p);
                    if (g.dayPeaks.length > 30) g.dayPeaks.shift();
                } else {
                    const best = g.dayPeaks.at(-1)!;
                    if (
                        (p.kg ?? 0) > (best.kg ?? 0) ||
                        (p.kg === best.kg && (p.reps ?? p.seconds ?? 0) > (best.reps ?? best.seconds ?? 0))
                    )
                        g.dayPeaks[g.dayPeaks.length - 1] = p;
                }
                g.rpe.add(set.rpe);
                g.rir.add(set.rir);
                g.rest.add(set.actualRestSeconds);
                if (p.kg !== null) g.completeLoads++;
                g.volume.add(p.volume);
                g.sessionVolume.add(p.volume);
                record(g, "maxVolume", g.sessionVolume.total, p);
                record(g, "maxWeight", p.kg, p);
                record(g, "maxReps", p.reps, p);
                record(g, "maxDurationSeconds", p.seconds, p);
                record(g, "maxSetVolume", p.volume, p);
                record(g, "maxSpeedKmh", p.speed, p);
                record(g, "maxInclinePercent", p.incline, p);
                record(g, "maxDistanceKm", p.distance, p);
                record(g, "estimated1RMKg", p.estimated1RMKg, p);
                record(g, "maxResistance", p.resistance, p);
                if (p.kg !== null) record(g, "repsAtKg:" + round(p.kg), p.reps, p);
                if (p.reps) {
                    record(g, "minAssistanceKgAtReps:" + p.reps, p.assistanceKg, p, true);
                    record(g, "minAssistanceLevelAtReps:" + p.reps, p.assistanceLevel, p, true);
                }
                if (p.seconds && p.distance)
                    record(g, "paceSecondsPerKm", round(p.seconds / p.distance), p, true);
            }
        }
    }
    results(today: string) {
        return [...this.groups.values()].map((group) => summarize(group, today));
    }
}

async function collectExerciseProgress(c: Context, includeHistory: boolean) {
    const performance = new Performance();
    const history = [];
    let totalWorkouts = 0;
    for await (const s of scan(c, false, includeHistory ? 32 : 64)) {
        const date = sessionDate(s, c);
        // Preserve totalWorkouts (any recorded working set) and all lifetime
        // source-bound metrics, without allocating unused chart accumulators.
        if (!includeHistory) {
            let hasWorkingSet = false;
            for (const ex of s.exercises) {
                if (ex.exerciseSlug !== c.slug) continue;
                performance.add(s, ex, date);
                if (ex.sets.some(working)) hasWorkingSet = true;
            }
            if (hasWorkingSet) totalWorkouts++;
            continue;
        }
        const normalize = sessionNormalizer();
        let totalSets = 0;
        const volume = new Sample(),
            reps = new Sample(),
            seconds = new Sample();
        const loads: number[] = [];
        for (const ex of s.exercises) {
            if (ex.exerciseSlug !== c.slug) continue;
            performance.add(s, ex, date, normalize);
            for (const set of ex.sets.filter(working)) {
                totalSets++;
                const n = normalize(ex, set);
                volume.add(n.volumeKgReps);
                reps.add(n.reps);
                seconds.add(n.seconds);
                for (const item of n.samples) if (n.comparable && item.kg !== null) loads.push(item.kg);
            }
        }
        if (!totalSets) continue;
        totalWorkouts++;
        history.push({
            sessionId: s._id,
            date: s.startedAt,
            localDate: date,
            split: s.split,
            totalSets,
            totalReps: reps.total,
            totalVolume: volume.total,
            totalDurationSeconds: seconds.total,
            maxWeight: loads.length ? Math.max(...loads) : null,
        });
        if (history.length > 90) history.shift();
    }
    const profiles = performance.results(c.today);
    return { performance, history, totalWorkouts, profiles };
}

export async function exerciseProgress(c: Context) {
    const { performance, history, totalWorkouts, profiles } = await collectExerciseProgress(c, true);
    const only = profiles.length === 1 ? profiles[0] : null;
    if (profiles.length > 1) for (const item of history) item.maxWeight = null;
    return {
        exerciseSlug: c.slug,
        formulaVersion,
        estimateFormula: "Epley-v1",
        displayUnits: c.units,
        recordScope: c.dates.from ? "selected-period" : "lifetime",
        totalWorkouts,
        history,
        historyTruncated: totalWorkouts > history.length,
        profiles,
        excludedSets: performance.excludedSets,
        availability: profiles.length ? "available" : "NO_DATA",
        asOf: c.cutoff ?? null,
        personalRecords: Object.fromEntries(
            ["maxWeight", "maxReps", "maxVolume", "maxDurationSeconds"].map((k) => [
                k,
                only?.records[k]?.value ?? null,
            ]),
        ),
    };
}

export async function getStrengthProfile(userId: string, slug: string, q: Input = {}) {
    return exerciseProgress(await context(userId, { ...q, exerciseSlug: slug }, "lifetime"));
}

// Internal AI read: identical owner-scoped lifetime records and source references
// without constructing unused 90-point history/chart rows.
export async function getStrengthProfileSummary(userId: string, slug: string, profile: AnalyticsProfileSnapshot) {
    const c = await context(userId, { exerciseSlug: slug }, "lifetime", profile);
    const { performance, totalWorkouts, profiles } = await collectExerciseProgress(c, false);
    return {
        recordScope: "lifetime" as const,
        totalWorkouts, profiles, excludedSets: performance.excludedSets,
        availability: profiles.length ? "available" : "NO_DATA",
    };
}
