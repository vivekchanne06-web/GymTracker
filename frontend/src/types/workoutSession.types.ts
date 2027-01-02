import type { TrackingType } from "./exercise.types";

import type { WorkoutSplit, CardioType, CardioIntensity } from "./workoutPlan.types";

// ==================== WORKOUT STATUS ====================

export const WorkoutStatus = {
    PARTIAL: "Partially Completed",
    IN_PROGRESS: "In Progress",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    SKIPPED: "Skipped",
} as const;

export type WorkoutStatus = (typeof WorkoutStatus)[keyof typeof WorkoutStatus];

// ==================== WORKOUT SET ====================

export interface IWorkoutSet {
    status?: string;
    setId?: string;
    setType?: string;
    loadUnit?: string;
    loadBasis?: string;
    implementCount?: number;
    equipmentWeight?: number;
    band?: string;
    isWarmup?: boolean;
    rpe?: number;
    rir?: number;
    actualRestSeconds?: number;
    notes?: string;
    distance?: number;
    resistance?: number;
    speed?: number;
    incline?: number;
    additionalWeight?: number;
    assistanceWeight?: number;
    assistanceLevel?: number;
    left?: { reps?: number; durationSeconds?: number };
    right?: { reps?: number; durationSeconds?: number };
    setNumber: number;

    weight?: number;
    reps?: number;
    durationSeconds?: number;

    completed: boolean;
}

// ==================== SESSION EXERCISE ====================

export interface IWorkoutSessionExercise {
    exerciseName?: string;
    equipment?: string;
    equipmentContextId?: string;
    exerciseType?: string;
    primaryMuscles?: string[];
    plannedRestSeconds?: number;
    exerciseId?: string;
    plannedSlotIndex?: number;
    exerciseSlug: string;
    slotName?: string;

    trackingType: TrackingType;
    perSide: boolean;

    sets: IWorkoutSet[];

    skipped: boolean;
    notes?: string;
}

// ==================== CARDIO SESSION ====================

export interface ICardioSession {
    type: CardioType;
    intensity: CardioIntensity;

    durationMinutes: number;

    speed?: number;
    incline?: number;
    resistance?: number;
    distance?: number;

    notes?: string;
}

// ==================== WORKOUT SESSION ====================

export interface IWorkoutSession {
    scheduledDate?:string;
    restTimer?: { endsAt: string; plannedRestSeconds: number };
    pausedAt?: string;
    pausedDurationMs?: number;
    planName?: string;
    aiRecommendationLink?: { historyId: string };
    planSnapshot?: { day: import("./workoutPlan.types").IWorkoutPlan };
    _id: string;

    workoutPlanId: string;

    split: WorkoutSplit;
    day: number;

    status: WorkoutStatus;

    exercises: IWorkoutSessionExercise[];
    cardio: ICardioSession[];

    startedAt: string;
    completedAt?: string;

    notes?: string;
    skipReason?: string;

    createdAt: string;
    updatedAt: string;

    __v: number;
}

// ==================== SKIP WORKOUT REQUEST ====================

export interface SkipWorkoutInput {
    reason?: string;
}

// ==================== FINISH WORKOUT REQUEST ====================

export interface FinishWorkoutInput {
    outcome?: "completed" | "partial";
    notes?: string;
}

// ==================== UPDATE SET REQUEST ====================

export interface UpdateWorkoutSetInput extends Partial<IWorkoutSet> {
    weight?: number;
    reps?: number;
    durationSeconds?: number;
    completed?: boolean;
}

// ==================== ADD EXERCISE REQUEST ====================

export interface AddExerciseInput {
    exerciseSlug: string;

    sets?: number;
    perSide?: boolean;
}

// ==================== REPLACE EXERCISE REQUEST ====================

export interface ReplaceExerciseInput {
    substitution?: boolean;
    newExerciseSlug: string;
}

// ==================== REORDER EXERCISES REQUEST ====================

export interface ReorderExercisesInput {
    fromIndex: number;
    toIndex: number;
}

// ==================== ADD CARDIO REQUEST ====================

export type AddCardioInput = ICardioSession;

// ==================== UPDATE CARDIO REQUEST ====================

export type UpdateCardioInput = Partial<ICardioSession>;
