import type { Types } from "mongoose";
import type { TrackingType } from "./exercise.types.ts";
import type {
    CardioType,
    CardioIntensity
} from "./workoutPlan.types.ts";
import type { IWorkoutDay } from "./workoutPlan.types.ts";

export enum WorkoutStatus {
    IN_PROGRESS = "In Progress",
    COMPLETED = "Completed",
    CANCELLED = "Cancelled",
    SKIPPED = "Skipped"
}

export enum WorkoutSkipAction {
    SKIP = "skip",
    REST = "rest",
    RESCHEDULE = "reschedule"
}

export interface IWorkoutSet {
    setNumber: number;
    weight?: number;
    reps?: number;
    durationSeconds?: number;
    distance?: number; // kilometers
    resistance?: number; // equipment resistance level
    completed: boolean;
    isWarmup?: boolean;
}

export interface IWorkoutSessionExercise {
    exerciseSlug: string;
    exerciseName?: string;
    slotName?: string;
    trackingType: TrackingType;
    perSide: boolean;
    sets: IWorkoutSet[];
    skipped: boolean;
    notes?: string;
}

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

export interface IWorkoutSession {
    userId: Types.ObjectId;
    localDate?: string;
    planName?: string;
    workoutPlanId?: Types.ObjectId;
    planSnapshot?: IWorkoutPlanSnapshot;
    split: string;
    day: number;
    status: WorkoutStatus;
    exercises: IWorkoutSessionExercise[];
    cardio: ICardioSession[];
    startedAt: Date;
    completedAt?: Date;
    notes?: string;
    skipReason?: string;
    workoutDayId?: Types.ObjectId;
    planVersion?: number;
    timezone?: string;
    skipAction?: WorkoutSkipAction;
    advancesRotation?: boolean;
    rescheduledTo?: string;
}

export interface IWorkoutSnapshotExerciseMetadata {
    exerciseSlug: string;
    exerciseName: string;
    trackingType: TrackingType;
}

export interface IWorkoutPlanSnapshot {
    day: IWorkoutDay;
    exerciseMetadata: IWorkoutSnapshotExerciseMetadata[];
}