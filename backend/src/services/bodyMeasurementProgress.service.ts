import BodyMeasurement from "../models/bodyMeasurement.model.ts";
import { measurementFields } from "../types/bodyMeasurement.types.ts";
import { change, formulaVersion, observed, Sample } from "../utils/analytics.ts";
import { getLocalDate, getWeekBounds } from "../utils/workoutDate.ts";
import { context, type Context, type Input } from "./analytics/query.ts";
import { measurementFilter } from "./bodyMeasurement.service.ts";

type Metric = (typeof measurementFields)[number];
type Observation = { value: number; date: Date; sourceId: string; updatedAt?: Date };
const rounded = (n: number) => Number(n.toFixed(2));

class Trend {
    first?: Observation;
    previous?: Observation;
    latest?: Observation;
    count = 0;
    min = Infinity;
    max = -Infinity;
    recent: number[] = [];
    periods = new Map<string, Sample>();
    add(point: Observation, day: string) {
        this.first ??= point;
        this.previous = this.latest;
        this.latest = point;
        this.count++;
        this.min = Math.min(this.min, point.value);
        this.max = Math.max(this.max, point.value);
        this.recent.push(point.value);
        if (this.recent.length > 7) this.recent.shift();
        for (const period of [getWeekBounds(day).start, day.slice(0, 7)]) {
            const sample = this.periods.get(period) ?? new Sample();
            sample.add(point.value);
            this.periods.set(period, sample);
            if (this.periods.size > 100) this.periods.delete(this.periods.keys().next().value!);
        }
    }
    result(field: Metric, c: Context, target?: number) {
        const starting = this.first?.value ?? null,
            current = this.latest?.value ?? null;
        const diff = change(this.count > 1 ? starting : null, current);
        const days = this.first && this.latest ? (+this.latest.date - +this.first.date) / 86400000 : 0;
        const unit = field === "weight" ? "kg" : field === "bodyFatPercentage" ? "%" : "in";
        const displayUnit =
            unit === "kg" && c.units === "imperial"
                ? "lb"
                : unit === "in" && c.units === "metric"
                  ? "cm"
                  : unit;
        const factor = displayUnit === "lb" ? 1 / 0.45359237 : displayUnit === "cm" ? 2.54 : 1;
        const periods = Array.from(this.periods, ([period, s]) => ({ period, mean: s.mean, count: s.count }));
        const lost = diff.absolute === null ? null : rounded(-diff.absolute);
        return {
            unit,
            displayUnit,
            displayValue: current === null ? null : rounded(current * factor),
            count: this.count,
            first: this.first ?? null,
            previous: this.previous ?? null,
            latest: this.latest ?? null,
            starting,
            current,
            lowest: this.count ? this.min : null,
            highest: this.count ? this.max : null,
            change: diff,
            sincePrevious: change(this.previous?.value ?? null, current),
            movingAverage:
                this.recent.length >= 2
                    ? rounded(this.recent.reduce((a, b) => a + b) / this.recent.length)
                    : null,
            movingAverageSamples: this.recent.length,
            weekly: periods.filter((p) => p.period.length === 10),
            monthly: periods.filter((p) => p.period.length === 7),
            lost,
            lossPercentage: diff.percent === null ? null : rounded(-diff.percent),
            averageWeeklyLoss: days >= 7 && lost !== null ? rounded((lost * 7) / days) : null,
            target: target ?? null,
            remaining: target != null && current !== null ? rounded(current - target) : null,
            targetProgressPercent:
                target != null && starting != null && starting !== target && current != null && this.count > 1
                    ? rounded((100 * (current - starting)) / (target - starting))
                    : null,
        };
    }
}

export async function measurementProgress(c: Context) {
    const rows = BodyMeasurement.find(measurementFilter(c))
        .sort({ date: 1, _id: 1 })
        .select("-userId -notes")
        .limit(10001)
        .maxTimeMS(10000)
        .lean()
        .cursor({ batchSize: 64 });
    const trends = new Map(measurementFields.map((f) => [f, new Trend()]));
    const history = [];
    let first: Date | undefined,
        latest: Date | undefined,
        totalMeasurements = 0;
    for await (const row of rows) {
        if (++totalMeasurements > 10000) throw new Error("Invalid measurement range, narrow the dates");
        first ??= row.date;
        latest = row.date;
        const day = getLocalDate(c.timezone, row.date);
        for (const key of measurementFields) {
            const value = row[key];
            if (observed(value))
                trends
                    .get(key)!
                    .add({ value, date: row.date, sourceId: String(row._id), updatedAt: row.updatedAt }, day);
        }
        history.push(row);
        if (history.length > 365) history.shift();
    }
    if (!first || !latest) return null;
    const metrics = Object.fromEntries(
        measurementFields.map((f) => [
            f,
            trends
                .get(f)!
                .result(
                    f,
                    c,
                    c.cutoff
                        ? undefined
                        : f === "weight"
                          ? c.profile?.targetWeight
                          : f === "waist"
                            ? c.profile?.targetWaist
                            : undefined,
                ),
        ]),
    );
    return {
        formulaVersion,
        trackingStartedAt: first,
        latestMeasurementAt: latest,
        trackingDays: Math.floor((+latest - +first) / 86400000) + 1,
        totalMeasurements,
        weight: metrics.weight,
        waist: metrics.waist,
        metrics,
        history,
        historyTruncated: history.length < totalMeasurements,
    };
}

export async function getBodyMeasurementProgress(userId: string, q: Input = {}) {
    const c = await context(userId, q, "lifetime");
    if (c.slug || c.programId) throw new Error("Invalid measurement filter");
    return measurementProgress(c);
}
