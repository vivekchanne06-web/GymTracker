import type {
    IWorkoutSession
} from "./workoutSession.types";

import {
    WorkoutStatus
} from "./workoutSession.types";

import type {
    WorkoutSplit
} from "./workoutPlan.types";


// ==================== HISTORY STATUS ====================

export type WorkoutHistoryStatus =
    | typeof WorkoutStatus.COMPLETED
    | typeof WorkoutStatus.SKIPPED
    | typeof WorkoutStatus.CANCELLED;


// ==================== HISTORY FILTERS ====================

export interface WorkoutHistoryFilters {
    page?: number;
    limit?: number;
    status?: WorkoutHistoryStatus;
}


// ==================== HISTORY ITEM ====================

export type IWorkoutHistoryItem = Pick<
    IWorkoutSession,
    | "_id"
    | "split"
    | "day"
    | "startedAt"
    | "completedAt"
    | "notes"
    | "skipReason"
> & {
    status: WorkoutHistoryStatus;
};


// ==================== PAGINATION ====================

export interface IPagination {
    page: number;
    limit: number;

    total: number;
    totalPages: number;

    hasNextPage: boolean;
    hasPreviousPage: boolean;
}


// ==================== WORKOUT HISTORY ====================

export interface IWorkoutHistory {
    workouts: IWorkoutHistoryItem[];
    pagination: IPagination;
}


// ==================== WORKOUT SUMMARY ====================

export interface IWorkoutSummary {
    sessionId: string;

    split: WorkoutSplit;
    day: number;

    status: typeof WorkoutStatus.COMPLETED;

    startedAt: string;
    completedAt?: string;

    workoutDurationMinutes: number;

    totalExercises: number;
    totalExercisesPerformed: number;
    totalSkippedExercises: number;

    totalCompletedSets: number;
    totalReps: number;
    totalVolume: number;
    totalExerciseDurationSeconds: number;

    totalCardioSegments: number;
    totalCardioMinutes: number;
    totalCardioDistance: number;

    notes?: string;
}