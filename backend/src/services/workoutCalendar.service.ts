import WorkoutSession from "../models/workoutSession.model.ts";
import { WorkoutStatus } from "../types/workoutSession.types.ts";

const TIMEZONE = "Asia/Kolkata";

export enum CalendarStatus {
    READY = "Ready",
    IN_PROGRESS = "In Progress",
    COMPLETED = "Completed",
    SKIPPED = "Skipped",
    AUTO_SKIPPED = "Automatically Skipped",
    CANCELLED = "Cancelled",
    REST_DAY = "Rest Day"
}

// Get calendar date according to Indian time
export const getIndiaDate = (
    date: Date = new Date()
): string => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);

    const year = parts.find(p => p.type === "year")?.value;
    const month = parts.find(p => p.type === "month")?.value;
    const day = parts.find(p => p.type === "day")?.value;

    return `${year}-${month}-${day}`;
};

// Check whether the calendar date is Sunday
export const isRestDay = (
    date: string = getIndiaDate()
): boolean => {
    return new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
};

// Convert a calendar date to Indian midnight
const startOfIndiaDay = (date: string): Date => {
    return new Date(`${date}T00:00:00+05:30`);
};

// Move to the next calendar date
const addDays = (date: string, days: number): string => {
    const result = new Date(`${date}T00:00:00Z`);

    result.setUTCDate(result.getUTCDate() + days);

    return result.toISOString().slice(0, 10);
};

// Get today's workout status
export const getTodayWorkoutStatus = async () => {
    const today = getIndiaDate();

    const sessions = await WorkoutSession.find({
        startedAt: {
            $gte: startOfIndiaDay(today),
            $lt: startOfIndiaDay(addDays(today, 1))
        }
    })
        .sort({ startedAt: -1 })
        .lean();

    const completed = sessions.find(
        session => session.status === WorkoutStatus.COMPLETED
    );

    if (completed) {
        return {
            date: today,
            status: CalendarStatus.COMPLETED,
            session: completed
        };
    }

    const active = sessions.find(
        session => session.status === WorkoutStatus.IN_PROGRESS
    );

    if (active) {
        return {
            date: today,
            status: CalendarStatus.IN_PROGRESS,
            session: active
        };
    }

    if (isRestDay(today)) {
        return {
            date: today,
            status: CalendarStatus.REST_DAY,
            session: null
        };
    }

    const skipped = sessions.find(
        session => session.status === WorkoutStatus.SKIPPED
    );

    if (skipped) {
        return {
            date: today,
            status: CalendarStatus.SKIPPED,
            session: skipped
        };
    }

    return {
        date: today,
        status: CalendarStatus.READY,
        session: null
    };
};

// Get workout attendance history
export const getWorkoutCalendar = async () => {
    const today = getIndiaDate();

    const firstSession = await WorkoutSession.findOne()
        .sort({ startedAt: 1 })
        .lean();

    // Do not count days before tracking began
    if (!firstSession) {
        return [{
            date: today,
            status: isRestDay(today)
                ? CalendarStatus.REST_DAY
                : CalendarStatus.READY
        }];
    }

    const firstDate = getIndiaDate(firstSession.startedAt);

    // Display the most recent 30 calendar days
    const recentDate = addDays(today, -29);
    const startDate = firstDate > recentDate
        ? firstDate
        : recentDate;

    const sessions = await WorkoutSession.find({
        startedAt: {
            $gte: startOfIndiaDay(startDate),
            $lt: startOfIndiaDay(addDays(today, 1))
        }
    }).lean();

    const calendar: {
        date: string;
        status: CalendarStatus;
    }[] = [];

    let currentDate = startDate;

    while (currentDate <= today) {
        const dailySessions = sessions.filter(
            session => getIndiaDate(session.startedAt) === currentDate
        );

        let status: CalendarStatus;

        if (dailySessions.some(
            s => s.status === WorkoutStatus.COMPLETED
        )) {
            status = CalendarStatus.COMPLETED;

        } else if (dailySessions.some(
            s => s.status === WorkoutStatus.IN_PROGRESS
        )) {
            status = CalendarStatus.IN_PROGRESS;

        } else if (isRestDay(currentDate)) {
            status = CalendarStatus.REST_DAY;

        } else if (dailySessions.some(
            s => s.status === WorkoutStatus.SKIPPED
        )) {
            status = CalendarStatus.SKIPPED;

        } else if (currentDate === today) {
            status = CalendarStatus.READY;

        } else if (dailySessions.some(
            s => s.status === WorkoutStatus.CANCELLED
        )) {
            status = CalendarStatus.CANCELLED;

        } else {
            status = CalendarStatus.AUTO_SKIPPED;
        }

        calendar.push({
            date: currentDate,
            status
        });

        currentDate = addDays(currentDate, 1);
    }

    return calendar;
};