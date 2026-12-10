import type {
    IProfile
} from "./profile.types";

import type {
    CalendarStatus,
    ICalendarDay
} from "./calendar.types";

import type {
    IWorkoutSession
} from "./workoutSession.types";

import type {
    INextWorkoutPlan
} from "./workoutPlan.types";

import type {
    IWorkoutHistoryItem,
    IWorkoutSummary
} from "./workoutHistory.types";

import type {
    IBodyComposition,
    IBodyMeasurementProgress
} from "./bodyAnalytics.types";


// ==================== TODAY'S WORKOUT ====================

export interface IDashboardToday {
    date: string;
    status: CalendarStatus;

    canStartWorkout: boolean;
    canSkipWorkout: boolean;
    canResumeWorkout: boolean;
}


// ==================== ATTENDANCE ====================

export interface IAttendance {
    completedDays: number;
    skippedDays: number;
    cancelledDays: number;
    restDays: number;

    calendar: ICalendarDay[];
}


// ==================== DASHBOARD ====================

export interface IDashboard {
    profile: IProfile | null;

    today: IDashboardToday;

    activeWorkout: IWorkoutSession | null;
    nextWorkoutPlan: INextWorkoutPlan | null;

    attendance: IAttendance;

    recentWorkouts: IWorkoutHistoryItem[];

    latestWorkoutSummary: IWorkoutSummary | null;

    bodyComposition: IBodyComposition | null;
    bodyProgress: IBodyMeasurementProgress | null;
}