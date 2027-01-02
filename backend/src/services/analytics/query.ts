import { Types } from "mongoose";
import { addLocalDays, getLocalDate, getWeekBounds, isLocalDate } from "../../utils/workoutDate.ts";
import { getProfile } from "../profile.service.ts";
import { historyFilter } from "../workoutHistory.service.ts";
import { getExerciseBySlug } from "../exercise.service.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import { WorkoutStatus, type IWorkoutSession } from "../../types/workoutSession.types.ts";

export type Input = Record<string, unknown>;
export type Session = IWorkoutSession & { _id: Types.ObjectId; __v?: number; updatedAt?: Date };
const keys = [
    "from",
    "to",
    "range",
    "exerciseSlug",
    "programId",
    "asOf",
    "order",
    "limit",
    "cursor",
    "workingOnly",
];
const invalid = () => new Error("Invalid analytics query");
export const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

export function rangeFor(today: string, query: Input, allTime = false) {
    const { range, from, to } = query;
    if (from !== undefined || to !== undefined) {
        if (
            range !== undefined ||
            !isLocalDate(from) ||
            !isLocalDate(to) ||
            from > to ||
            (!allTime && daysBetween(from, to) >= 366)
        )
            throw invalid();
        return { from, to };
    }
    if (range === undefined && allTime) return {};
    const { start } = getWeekBounds(today);
    if (range === "current-week") return { from: start, to: today };
    if (range === "previous-week") return { from: addLocalDays(start, -7), to: addLocalDays(start, -1) };
    if (range === "current-month") return { from: today.slice(0, 7) + "-01", to: today };
    const days = /^last-(7|30|90|180|365)$/.exec(String(range ?? "last-30"))?.[1];
    if (!days) throw invalid();
    return { from: addLocalDays(today, 1 - Number(days)), to: today };
}

export function pagination(q: Input) {
    const limit = Number(q.limit ?? 20);
    if (
        (q.limit !== undefined && !/^[1-9]\d?$/.test(String(q.limit))) ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50 ||
        (q.order !== undefined && q.order !== "asc" && q.order !== "desc")
    )
        throw invalid();
    const order: 1 | -1 = q.order === "asc" ? 1 : -1;
    let cursor;
    if (q.cursor !== undefined) {
        const match = /^(-?\d{1,15})\.([a-f0-9]{24})$/.exec(String(q.cursor));
        if (!match) throw invalid();
        cursor = { date: new Date(Number(match[1])), id: new Types.ObjectId(match[2]) };
    }
    return { limit, order, cursor };
}

export function after(field: string, page: ReturnType<typeof pagination>) {
    if (!page.cursor) return {};
    const op = page.order === 1 ? "$gt" : "$lt";
    const { date, id } = page.cursor;
    return { $or: [{ [field]: { [op]: date } }, { [field]: date, _id: { [op]: id } }] };
}

export type AnalyticsProfileSnapshot = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

// Optional server-read snapshot for the AI builder only; public routes never supply one.
export async function context(userId: string, q: Input = {}, mode: "range" | "history" | "lifetime" = "range",
    profileSnapshot?: AnalyticsProfileSnapshot) {
    if (
        !Types.ObjectId.isValid(userId) ||
        Object.entries(q).some(([k, v]) => !keys.includes(k) || typeof v !== "string" || !v || v.length > 120)
    )
        throw invalid();
    const { exerciseSlug, programId, asOf, workingOnly } = q as Record<string, string>;
    if (
        (workingOnly && !["true", "false"].includes(workingOnly)) ||
        (workingOnly && mode !== "history") ||
        (mode !== "history" && (q.limit || q.cursor || q.order)) ||
        (exerciseSlug && !/^[a-z0-9-]+$/i.test(exerciseSlug)) ||
        (programId && !/^[a-f\d]{24}$/i.test(programId))
    )
        throw invalid();
    const cutoff = asOf ? new Date(asOf) : undefined;
    if (
        cutoff &&
        (!Number.isFinite(+cutoff) ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(asOf) ||
            !isLocalDate(asOf.slice(0, 10)) ||
            +cutoff > Date.now())
    )
        throw invalid();
    const slug = exerciseSlug?.toLowerCase();
    if (slug?.startsWith("custom-") && !(await getExerciseBySlug(userId, slug, true)))
        throw new Error("Exercise not found");
    if (programId && !(await WorkoutProgram.exists({ userId, _id: programId, schemaVersion: 2 })))
        throw new Error("Workout plan not found");
    if (profileSnapshot && String(profileSnapshot.userId) !== userId) throw invalid();
    const profile = profileSnapshot ?? await getProfile(userId);
    const timezone = profile?.preferences.timezone ?? "Asia/Kolkata";
    const today = getLocalDate(timezone, cutoff);
    const dates = rangeFor(today, q, mode !== "range");
    const page = pagination(q);
    return {
        userId,
        profile,
        timezone,
        today,
        dates,
        page,
        cutoff,
        slug,
        programId,
        workingOnly: workingOnly === "true",
        units: profile?.preferences.units ?? "metric",
    };
}

export type Context = Awaited<ReturnType<typeof context>>;

export async function queryFor(c: Context, allStatuses = false) {
    const filter = await historyFilter(
        c.userId,
        allStatuses ? "all" : "performed",
        { ...c.dates, exerciseSlug: c.slug, programId: c.programId },
        c.timezone,
    );
    // Only finalized revisions known by the cutoff can enter a historical replay.
    if (c.cutoff)
        Object.assign(filter, {
            updatedAt: { $lte: c.cutoff },
            createdAt: { $lte: c.cutoff },
            startedAt: { $lte: c.cutoff },
            $and: [
                {
                    $or: [
                        { completedAt: { $lte: c.cutoff } },
                        { status: WorkoutStatus.SKIPPED },
                        { status: WorkoutStatus.CANCELLED, cancelledAt: { $lte: c.cutoff } },
                    ],
                },
            ],
        });
    return filter;
}

export const sessionDate = (s: Session, c: Context) =>
    s.localDate ?? getLocalDate(s.timezone ?? c.timezone, s.startedAt);

// Enforce a work budget. Never return a truncated all-time record as a real maximum.
export async function* scan(c: Context, allStatuses = false, batchSize: 32 | 64 = 32) {
    const filter = await queryFor(c, allStatuses);
    const stream = WorkoutSession.find(filter)
        .select(
            "-planSnapshot -corrections -notes -feedback.notes -feedback.discomfort -exercises.notes -exercises.sets.notes -cardio.notes",
        )
        .sort({ startedAt: 1, _id: 1 })
        .limit(10001)
        .maxTimeMS(15000)
        .lean()
        .cursor({ batchSize });
    let count = 0;
    for await (const s of stream) {
        if (++count > 10000) throw new Error("Invalid analytics range, narrow the dates");
        yield s as Session;
    }
}
