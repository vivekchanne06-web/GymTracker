import { pagination, rangeFor, after } from "../../services/analytics/query.ts";
import { it, expect } from "vitest";
import { Equipment, TrackingType as Mode } from "../../types/exercise.types.ts";
import {
    WorkoutLoadBasis as Basis,
    WorkoutSetStatus,
    WorkoutSetType as Kind,
} from "../../types/workoutSession.types.ts";
import { change, duration, estimatedMax, normalizeSet, sessionNormalizer, Sample, working } from "../../utils/analytics.ts";

const ex = { equipment: Equipment.BARBELL, trackingType: Mode.WEIGHT_REPS, perSide: false };
const set = { completed: true, setNumber: 1, reps: 8, weight: 20 };

it("preserves units, sides, explicit zero and unavailable metrics", () => {
    expect(normalizeSet(ex, { ...set, loadBasis: Basis.DUMBBELL, implementCount: 2 }).volumeKgReps).toBe(320);
    expect(normalizeSet(ex, { ...set, loadUnit: "lb" }).volumeKgReps).toBeCloseTo(72.5747792);
    expect(normalizeSet(ex, { ...set, loadBasis: Basis.SIDE })).toMatchObject({
        volumeKgReps: null,
        volumeStatus: "missing",
    });
    expect(normalizeSet(ex, { ...set, loadBasis: Basis.SIDE, equipmentWeight: 0 }).volumeKgReps).toBe(320);
    expect(normalizeSet(ex, { ...set, weight: 0 }).volumeKgReps).toBe(0);
    expect(normalizeSet({ ...ex, perSide: true }, set).reps).toBe(16);
    const result = normalizeSet(
        { ...ex, perSide: true },
        { completed: true, setNumber: 1, left: { weight: 10, reps: 8 }, right: { weight: 12, reps: 6 } },
    );
    expect(result.volumeKgReps).toBe(152);
    expect(result.samples.map((s) => s.estimated1RMKg)).toEqual([12.666667, 14.4]);
    expect(
        normalizeSet({ ...ex, trackingType: Mode.REPS }, { ...set, weight: undefined, additionalWeight: 5 })
            .volumeKgReps,
    ).toBe(40);
    expect(normalizeSet(ex, { ...set, weight: undefined, assistanceWeight: 5 }).volumeStatus).toBe(
        "inapplicable",
    );
    expect(normalizeSet({ ...ex, equipment: Equipment.MACHINE }, set).comparable).toBe(false);
    expect(normalizeSet({ ...ex, equipment: Equipment.DUMBBELL }, set).comparable).toBe(false);
    expect(
        normalizeSet(
            { ...ex, trackingType: Mode.DURATION },
            { completed: true, setNumber: 1, durationSeconds: 60 },
        ),
    ).toMatchObject({ seconds: 60, reps: null, volumeKgReps: null });
});

it("excludes ineligible sets and high-rep or invalid estimates", () => {
    for (const setType of [Kind.BACK_OFF, Kind.DROP, Kind.FAILURE, Kind.WARM_UP])
        expect(working({ ...set, setType })).toBe(false);
    for (const status of [WorkoutSetStatus.INCOMPLETE, WorkoutSetStatus.SKIPPED, WorkoutSetStatus.PENDING])
        expect(working({ ...set, status })).toBe(false);
    expect(working({ ...set, isWarmup: true })).toBe(false);
    for (const reps of [null, 0, 1, 3.4, 11, Infinity]) expect(estimatedMax(60, reps)).toBeNull();
    expect(estimatedMax(60, 10)).toBe(80);
    expect(estimatedMax(-1, 6)).toBeNull();
});

it("tracks observations and distinguishes pauses, missing data and zero denominators", () => {
    const sample = new Sample();
    sample.add(null);
    expect(sample.total).toBeNull();
    sample.add(0);
    sample.add(60);
    expect(sample.mean).toBe(30);
    expect(change(null, 1).direction).toBe("insufficient");
    expect(change(0, 5).percent).toBeNull();
    expect(change(5, 5).direction).toBe("stable");
    expect(change(10, 5).percent).toBe(-50);
    const dates = { startedAt: new Date(0), completedAt: new Date(3600000) };
    expect(duration(dates).unpausedSeconds).toBeNull();
    expect(duration({ ...dates, pausedDurationMs: 900000 })).toMatchObject({
        elapsedSeconds: 3600,
        unpausedSeconds: 2700,
    });
});

it("bounds rolling and calendar dates and rejects malformed cursors", () => {
    const date = "2026-01-01";
    expect(rangeFor(date, { range: "previous-week" })).toEqual({ from: "2025-12-22", to: "2025-12-28" });
    expect(rangeFor(date, { range: "current-month" }).from).toBe(date);
    expect(rangeFor(date, { range: "current-week" }).from).toBe("2025-12-29");
    expect(rangeFor(date, { range: "last-7" }).from).toBe("2025-12-26");
    for (const q of [{ from: "2020-01-01", to: date }, { from: date }, { range: "forever" }])
        expect(() => rangeFor(date, q)).toThrow();
    for (const q of [{ cursor: "bad" }, { limit: "100" }, { order: "bad" }])
        expect(() => pagination(q)).toThrow();
    expect(after("date", pagination({ order: "asc", cursor: "1.0123456789abcdef01234567" }))).toHaveProperty(
        "$or",
    );
});

it("memoizes only the same exercise/set pair within one immutable session", () => {
    const normalized = sessionNormalizer();
    const barbell = normalized(ex, set);
    expect(barbell).toBe(normalized(ex, set));
    const machine = { ...ex, equipment: Equipment.MACHINE };
    expect(normalized(machine, set)).toEqual(normalizeSet(machine, set));
    expect(normalized(machine, set)).not.toBe(barbell);
    const corrected = { ...set, weight: 35 };
    expect(normalized(ex, corrected)).toEqual(normalizeSet(ex, corrected));
    expect(sessionNormalizer()(ex, set)).toEqual(barbell);
    expect(sessionNormalizer()(ex, set)).not.toBe(barbell);
});
