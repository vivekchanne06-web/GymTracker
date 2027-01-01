import type { WorkoutSplit } from "./workoutPlan.types";

// ==================== PERFORMANCE SET ====================

export interface IPerformanceSet {
    setNumber: number;

    loadUnit?: string;
    loadBasis?: string;
    implementCount?: number;
    equipmentWeight?: number;
    equipmentContextId?: string;
    assistanceWeight?: number;
    assistanceLevel?: number;
    additionalWeight?: number;
    resistance?: number;
    distance?: number;
    speed?: number;
    incline?: number;
    band?: string;
    left?: { reps?: number; durationSeconds?: number };
    right?: { reps?: number; durationSeconds?: number };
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
    profiles: {
        mode: string;
        equipment?: string;
        basis: string;
        side?: string;
        equipmentContextId?: string;
        sufficiency: string;
        records: Record<string, { value: number }>;
    }[];
    exerciseSlug: string;

    totalWorkouts: number;

    personalRecords: IExercisePersonalRecords;

    history: IExercisePerformanceHistory[];
}
