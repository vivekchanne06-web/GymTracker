import type {
    TrackingType
} from "./exercise.types";

import type {
    WorkoutSplit,
    CardioType,
    CardioIntensity
} from "./workoutPlan.types";


// ==================== WORKOUT STATUS ====================

export const WorkoutStatus = {
    IN_PROGRESS: "In Progress",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    SKIPPED: "Skipped"
} as const;

export type WorkoutStatus =
    typeof WorkoutStatus[keyof typeof WorkoutStatus];


// ==================== WORKOUT SET ====================

export interface IWorkoutSet {
    setNumber: number;

    weight?: number;
    reps?: number;
    durationSeconds?: number;

    completed: boolean;
}


// ==================== SESSION EXERCISE ====================

export interface IWorkoutSessionExercise {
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
    notes?: string;
}


// ==================== UPDATE SET REQUEST ====================

export interface UpdateWorkoutSetInput {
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