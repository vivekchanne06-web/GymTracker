import type {
    WorkoutSplit
} from "./workoutPlan.types";


// ==================== PERFORMANCE SET ====================

export interface IPerformanceSet {
    setNumber: number;

    weight?: number;
    reps?: number;
    durationSeconds?: number;

    perSide: boolean;
}


// ==================== PREVIOUS PERFORMANCE ====================

export interface IPreviousExercisePerformance {
    sessionId: string;
    exerciseSlug: string;

    split: WorkoutSplit;
    performedAt: string;

    totalSets: number;
    totalReps: number;
    totalVolume: number;

    maxWeight: number | null;

    sets: IPerformanceSet[];
}


// ==================== PERSONAL RECORDS ====================

export interface IExercisePersonalRecords {
    maxWeight: number | null;
    maxReps: number;
    maxVolume: number;
    maxDurationSeconds: number;
}


// ==================== PERFORMANCE HISTORY ====================

export interface IExercisePerformanceHistory {
    sessionId: string;

    date: string;
    split: WorkoutSplit;

    totalSets: number;
    totalReps: number;
    totalVolume: number;
    totalDurationSeconds: number;

    maxWeight: number | null;
}


// ==================== EXERCISE PROGRESS ====================

export interface IExerciseProgress {
    exerciseSlug: string;

    totalWorkouts: number;

    personalRecords: IExercisePersonalRecords;

    history: IExercisePerformanceHistory[];
}