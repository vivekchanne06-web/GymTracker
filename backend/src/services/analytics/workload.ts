import { ExerciseType, TrackingType, type MuscleGroup } from "../../types/exercise.types.ts";
import {
    WorkoutSetType as Kind,
    WorkoutStatus,
    type ICardioMetrics,
    type IWorkoutSessionExercise,
} from "../../types/workoutSession.types.ts";
import { completed, duration, normalizeSet, round, Sample, working } from "../../utils/analytics.ts";
import { getWeekBounds } from "../../utils/workoutDate.ts";
import { getExercisesBySlugs } from "../exercise.service.ts";
import { daysBetween, type Context, type Session } from "./query.ts";

export class Workload {
    private days = new Set<string>();
    private time = new Sample();
    private elapsed = new Sample();
    private reps = new Sample();
    private workVolume = new Sample();
    private volume = new Sample();
    private seconds = new Sample();
    private rest = new Sample();
    private rpe = new Sample();
    private rir = new Sample();
    private fatigue = new Sample();
    private energy = new Sample();
    private difficulty = new Sample();
    private sets = Object.fromEntries(Object.values(Kind).map((k) => [k, 0]));
    private full = 0;
    private partial = 0;
    private missing = 0;
    add(s: Session, date: string, exercises: IWorkoutSessionExercise[], normalize = normalizeSet) {
        this.days.add(date);
        if (s.status === WorkoutStatus.COMPLETED) this.full++;
        else this.partial++;
        const time = duration(s);
        this.time.add(time.unpausedSeconds);
        this.elapsed.add(time.elapsedSeconds);
        this.fatigue.add(s.feedback?.fatigue);
        this.energy.add(s.feedback?.energy);
        this.difficulty.add(s.feedback?.difficulty);
        for (const ex of exercises)
            for (const set of ex.sets.filter(completed)) {
                const n = normalize(ex, set);
                this.sets[n.kind]++;
                if (n.kind === Kind.WARM_UP || set.isWarmup) continue;
                if (n.volumeStatus === "missing") this.missing++;
                this.volume.add(n.volumeKgReps);
                this.reps.add(n.reps);
                this.seconds.add(n.seconds);
                this.rest.add(set.actualRestSeconds);
                if (n.working) {
                    this.workVolume.add(n.volumeKgReps);
                    this.rpe.add(set.rpe);
                    this.rir.add(set.rir);
                }
            }
    }
    result() {
        return {
            totalWorkouts: this.full + this.partial,
            completed: this.full,
            partial: this.partial,
            trainingDays: this.days.size,
            sets: this.sets,
            workingSets: this.sets.working,
            totalReps: this.reps.total,
            volumeKgReps: this.volume.total,
            workingVolumeKgReps: this.workVolume.total,
            missingVolumeSets: this.missing,
            unpausedSeconds: this.time.total,
            averageUnpausedSeconds: this.time.mean,
            knownDurations: this.time.count,
            elapsedSeconds: this.elapsed.total,
            exerciseSeconds: this.seconds.total,
            actualRestSeconds: this.rest.total,
            averageRestSeconds: this.rest.mean,
            averageRpe: this.rpe.mean,
            averageRir: this.rir.mean,
            feedback: {
                fatigue: this.fatigue.mean,
                energy: this.energy.mean,
                difficulty: this.difficulty.mean,
            },
        };
    }
}

type Segment = ICardioMetrics & {
    seconds: number;
    date: string;
    sessionId: string;
    revision?: number;
    index: number;
    exerciseId?: string;
};
function activity() {
    return {
        days: new Set<string>(),
        duration: new Sample(),
        distance: new Sample(),
        timedDistance: new Sample(),
        timedSeconds: new Sample(),
        user: new Sample(),
        equipment: new Sample(),
        unknown: new Sample(),
        longest: null as Segment | null,
        farthest: null as Segment | null,
        fastest: null as Segment | null,
        history: [] as Segment[],
        count: 0,
    };
}
export class Cardio {
    private groups = new Map<string, ReturnType<typeof activity>>();
    private total = new Sample();
    private days = new Set<string>();
    private add(
        key: string,
        seconds: number,
        metrics: ICardioMetrics,
        s: Session,
        date: string,
        index: number,
        exerciseId?: string,
    ) {
        if (!(seconds > 0)) return;
        const { speed, incline, resistance, calories, calorieSource, distance } = metrics;
        const entry = {
            speed,
            incline,
            resistance,
            calories,
            calorieSource,
            distance,
            seconds,
            date,
            index,
            exerciseId,
            sessionId: String(s._id),
            revision: s.__v,
        };
        const g = this.groups.get(key) ?? activity();
        this.groups.set(key, g);
        g.days.add(date);
        this.days.add(date);
        g.count++;
        g.duration.add(seconds);
        this.total.add(seconds);
        g.distance.add(distance);
        (calorieSource === "user" ? g.user : calorieSource === "equipment" ? g.equipment : g.unknown).add(
            calories,
        );
        if (!g.longest || seconds > g.longest.seconds) g.longest = entry;
        if (distance != null && (!g.farthest || distance > g.farthest.distance!)) g.farthest = entry;
        if (distance && distance > 0) {
            g.timedDistance.add(distance);
            g.timedSeconds.add(seconds);
            if (!g.fastest || seconds / distance < g.fastest.seconds / g.fastest.distance!) g.fastest = entry;
        }
        g.history.push(entry);
        if (g.history.length > 90) g.history.shift();
    }
    session(s: Session, date: string, exercises: IWorkoutSessionExercise[], filtered: boolean) {
        if (!filtered)
            s.cardio.forEach((item, i) => this.add(item.type, item.durationMinutes * 60, item, s, date, i));
        for (const ex of exercises) {
            if (
                ex.exerciseType !== ExerciseType.CARDIO &&
                ex.trackingType !== TrackingType.DURATION_DISTANCE &&
                ex.trackingType !== TrackingType.DURATION_RESISTANCE
            )
                continue;
            ex.sets.forEach((set, i) => {
                if (!completed(set) || set.isWarmup || set.setType === Kind.WARM_UP) return;
                const key = [ex.exerciseSlug, ex.trackingType, ex.equipment, ex.equipmentContextId].join("/");
                this.add(key, set.durationSeconds ?? 0, set, s, date, i, ex.exerciseId?.toString());
            });
        }
    }
    result() {
        return {
            totalSeconds: this.total.total,
            trainingDays: this.days.size,
            modalities: Array.from(this.groups, ([modality, g]) => ({
                modality,
                trainingDays: g.days.size,
                segments: g.count,
                seconds: g.duration.total,
                distanceKm: g.distance.total,
                averageSpeedKmh: g.timedSeconds.sum
                    ? round((g.timedDistance.sum * 3600) / g.timedSeconds.sum)
                    : null,
                paceSecondsPerKm: g.timedDistance.sum ? round(g.timedSeconds.sum / g.timedDistance.sum) : null,
                calories: { user: g.user.total, equipment: g.equipment.total, unknown: g.unknown.total },
                records: { longest: g.longest, farthest: g.farthest, fastest: g.fastest },
                history: g.history,
                historyTruncated: g.count > g.history.length,
            })),
        };
    }
}

type MuscleInfo = { primaryMuscles?: MuscleGroup[]; secondaryMuscles?: MuscleGroup[] };
function muscle() {
    return {
        primary: 0,
        secondary: 0,
        dates: new Set<string>(),
        weekly: new Map<string, number>(),
        monthly: new Map<string, number>(),
    };
}
export class Muscles {
    private groups = new Map<MuscleGroup, ReturnType<typeof muscle>>();
    private missing = new Map<string, Map<string, number>>();
    private sources = { snapshot: 0, catalogFallback: 0, unavailable: 0 };
    private attribute(info: MuscleInfo, date: string, count: number) {
        const primary = new Set(info.primaryMuscles);
        for (const name of new Set([...primary, ...(info.secondaryMuscles ?? [])])) {
            const g = this.groups.get(name) ?? muscle();
            this.groups.set(name, g);
            if (primary.has(name)) g.primary += count;
            else g.secondary += count;
            g.dates.add(date);
            const week = getWeekBounds(date).start,
                month = date.slice(0, 7);
            g.weekly.set(week, (g.weekly.get(week) ?? 0) + count);
            g.monthly.set(month, (g.monthly.get(month) ?? 0) + count);
        }
    }
    add(ex: IWorkoutSessionExercise, date: string) {
        const count = ex.sets.filter(working).length;
        if (!count) return;
        if (ex.primaryMuscles) {
            this.sources.snapshot += count;
            this.attribute(ex, date, count);
        } else {
            const byDay = this.missing.get(ex.exerciseSlug) ?? new Map<string, number>();
            byDay.set(date, (byDay.get(date) ?? 0) + count);
            this.missing.set(ex.exerciseSlug, byDay);
        }
    }
    async result(c: Context) {
        const catalog = c.cutoff ? [] : await getExercisesBySlugs(c.userId, [...this.missing.keys()], true);
        const map = new Map(catalog.map((ex) => [ex.slug, ex]));
        for (const [slug, byDay] of this.missing) {
            const ex = map.get(slug);
            for (const [date, count] of byDay) {
                if (ex) {
                    this.sources.catalogFallback += count;
                    this.attribute(ex, date, count);
                } else this.sources.unavailable += count;
            }
        }
        return {
            metadataSources: this.sources,
            groups: Array.from(this.groups, ([name, g]) => {
                const last = [...g.dates].sort().at(-1)!;
                return {
                    name,
                    primary: g.primary,
                    secondary: g.secondary,
                    trainingDays: g.dates.size,
                    last,
                    daysSince: daysBetween(last, c.today),
                    weekly: Object.fromEntries(g.weekly),
                    monthly: Object.fromEntries(g.monthly),
                };
            }),
        };
    }
}
