import type { IWorkoutSession } from "./workoutSession.types";

// ==================== CALENDAR STATUS ====================

export const CalendarStatus = {
    PARTIAL: "Partially Completed",
    READY: "Ready",
    IN_PROGRESS: "In Progress",
    COMPLETED: "Completed",
    SKIPPED: "Skipped",
    AUTO_SKIPPED: "Automatically Skipped",
    CANCELLED: "Cancelled",
    REST_DAY: "Rest Day",
} as const;

export type CalendarStatus = (typeof CalendarStatus)[keyof typeof CalendarStatus];

// ==================== CALENDAR DAY ====================

export interface ICalendarDay {
    date: string;
    status: CalendarStatus;
}

// ==================== TODAY WORKOUT STATUS ====================

export interface ITodayWorkoutStatus {
    date: string;
    status: CalendarStatus;
    session: IWorkoutSession | null;
}
