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
    analytics: {
        consistency: {
            calendar: { date: string; completed: number; partial: number; occurrence: string }[];
        };
        exerciseTrends: {
            slug: string;
            latest: { date: string; kg: number | null; reps: number | null } | null;
        }[];
        workouts: {
            daily: {
                period: string;
                completed: number;
                trainingDays: number;
                workingSets: number;
                volumeKgReps: number | null;
                missingVolumeSets: number;
            }[];
        };
    };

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