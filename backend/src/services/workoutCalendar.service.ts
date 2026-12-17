import WorkoutSession from "../models/workoutSession.model.ts";
import { WorkoutStatus } from "../types/workoutSession.types.ts";
import { getPreferences } from "./profile.service.ts";

export enum CalendarStatus {
    READY = "Ready",
    IN_PROGRESS = "In Progress",
    COMPLETED = "Completed",
    SKIPPED = "Skipped",
    AUTO_SKIPPED = "Automatically Skipped",
    CANCELLED = "Cancelled",
    REST_DAY = "Rest Day"
}

function addDays(date: string, days: number) {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return result.toISOString().slice(0, 10);
}

async function schedule(userId: string) {
    const { timezone, restDays } = await getPreferences(userId);
    const localDate = new Intl.DateTimeFormat("sv-SE", {
        timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"
    }).format;
    const today = localDate(new Date());

    function classify<T extends { status: WorkoutStatus }>(date: string, sessions: T[]) {
        const completed = sessions.find(s => s.status === WorkoutStatus.COMPLETED);
        if (completed) return { status: CalendarStatus.COMPLETED, session: completed };
        const active = sessions.find(s => s.status === WorkoutStatus.IN_PROGRESS);
        if (active) return { status: CalendarStatus.IN_PROGRESS, session: active };
        const skipped = sessions.find(s => s.status === WorkoutStatus.SKIPPED);
        if (skipped) return { status: CalendarStatus.SKIPPED, session: skipped };

        const rest = restDays.includes(new Date(date).getUTCDay());
        const status = rest ? CalendarStatus.REST_DAY :
            date === today ? CalendarStatus.READY :
            sessions.length ? CalendarStatus.CANCELLED : CalendarStatus.AUTO_SKIPPED;
        return { status, session: null };
    }

    // Pad by a UTC day on each side, then group in local time, including DST days.
    const range = (start: string) => ({
        userId, startedAt: { $gte: new Date(addDays(start, -1)), $lt: new Date(addDays(today, 2)) }
    });
    return { today, localDate, classify, range };
}

export async function getTodayWorkoutStatus(userId: string) {
    const { today, localDate, classify, range } = await schedule(userId);
    const sessions = await WorkoutSession.find(range(today)).sort({ startedAt: -1 }).lean();
    const daily = sessions.filter(s => localDate(s.startedAt) === today);
    return { date: today, ...classify(today, daily) };
}

export async function getWorkoutCalendar(userId: string) {
    const { today, localDate, classify, range } = await schedule(userId);
    const first = await WorkoutSession.findOne({ userId }).sort({ startedAt: 1 }).select("startedAt").lean();
    const start = first ? localDate(first.startedAt) : today;
    const recent = addDays(today, -29);
    const sessions = await WorkoutSession.find(range(recent)).select("startedAt status").lean();
    const days = new Map<string, typeof sessions>();
    for (const session of sessions) {
        const date = localDate(session.startedAt);
        if (!days.has(date)) days.set(date, []);
        days.get(date)!.push(session);
    }
    const calendar = [];
    for (let date = start > recent ? start : recent; date <= today; date = addDays(date, 1)) {
        const { status } = classify(date, days.get(date) ?? []);
        calendar.push({ date, status });
    }
    return calendar;
}
