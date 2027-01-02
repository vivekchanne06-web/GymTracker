import type { WorkoutRecommendationLink } from "./aiRecommendation.types.ts";
import type { Types } from "mongoose";
import type { MuscleGroup, Equipment, ExerciseType, TrackingType } from "./exercise.types.ts";
import type {
    CardioType,
    CardioIntensity
} from "./workoutPlan.types.ts";
import type { IWorkoutDay } from "./workoutPlan.types.ts";

export enum WorkoutStatus {
    IN_PROGRESS = "In Progress",
    COMPLETED = "Completed",
    PARTIAL = "Partially Completed",
    CANCELLED = "Cancelled",
    SKIPPED = "Skipped"
}

export enum WorkoutStartMode {
    SCHEDULED = "scheduled",
    FREESTYLE = "freestyle",
    UNSCHEDULED = "unscheduled"
}

export const scheduledWorkoutStatuses = [
    WorkoutStatus.IN_PROGRESS,
    WorkoutStatus.COMPLETED,
    WorkoutStatus.PARTIAL,
    WorkoutStatus.SKIPPED
];

export enum WorkoutSkipAction {
    SKIP = "skip",
    REST = "rest",
    RESCHEDULE = "reschedule"
}

export enum CalorieSource {
    USER = "user",
    EQUIPMENT = "equipment"
}

export interface ICardioMetrics {
    speed?: number; // km/h
    incline?: number; // percent
    distance?: number; // kilometers
    resistance?: number; // equipment-specific level
    calories?: number; // kcal, as reported
    calorieSource?: CalorieSource;
}

export enum WorkoutSetType {
    WARM_UP = "warm-up",
    WORKING = "working",
    DROP = "drop",
    BACK_OFF = "back-off",
    FAILURE = "failure"
}

export enum WorkoutSetStatus {
    PENDING = "pending",
    COMPLETED = "completed",
    SKIPPED = "skipped",
    INCOMPLETE = "incomplete"
}

export enum WorkoutLoadBasis {
    TOTAL = "total-external",
    DUMBBELL = "per-dumbbell",
    SIDE = "per-side",
    ADDED = "added-bodyweight",
    ASSISTANCE = "assistance"
}

export interface IWorkoutSide {
    reps?: number;
    durationSeconds?: number;
    weight?: number;
}

export interface IWorkoutSet extends ICardioMetrics {
    setId?: Types.ObjectId;
    setNumber: number;
    plannedSetNumber?: number;
    setType?: WorkoutSetType;
    status?: WorkoutSetStatus;
    rpe?: number;
    rir?: number;
    actualRestSeconds?: number;
    notes?: string;
    completedAt?: Date;
    weight?: number;
    loadBasis?: WorkoutLoadBasis;
    loadUnit?: "kg" | "lb";
    implementCount?: 1 | 2;
    equipmentWeight?: number;
    left?: IWorkoutSide;
    right?: IWorkoutSide;
    reps?: number;
    durationSeconds?: number;
    bodyweight?: number; // kg
    additionalWeight?: number; // kg added to a bodyweight movement
    assistanceWeight?: number; // kg of assistance
    assistanceLevel?: number; // equipment-specific level
    band?: string;
    completed: boolean;
    isWarmup?: boolean;
}

export interface IWorkoutSessionExercise {
    exerciseId?: Types.ObjectId;
    equipmentContextId?: string;
    exerciseSlug: string;
    exerciseName?: string;
    slotName?: string;
    plannedSlotIndex?: number;
    plannedExerciseSlug?: string;
    replacedExerciseSlug?: string;
    replacedExerciseId?: Types.ObjectId;
    replacementReason?: string;
    plannedRestSeconds?: number;
    trackingType: TrackingType;
    exerciseType?: ExerciseType;
    equipment?: Equipment;
    primaryMuscles?: MuscleGroup[];
    secondaryMuscles?: MuscleGroup[];
    perSide: boolean;
    sets: IWorkoutSet[];
    skipped: boolean;
    notes?: string;
}

export interface ICardioSession extends ICardioMetrics {
    type: CardioType;
    intensity: CardioIntensity;
    durationMinutes: number;
    notes?: string;
}

export interface IWorkoutFeedback {
    difficulty?: number;
    energy?: number;
    fatigue?: number;
    completionPercent?: number;
    notes?: string;
    discomfort?: { exerciseSlug: string; severity: number; notes?: string }[];
}

export interface IWorkoutCorrection {
    at: Date;
    version: number;
    exerciseIndex?: number;
    setNumber?: number;
    setId?: Types.ObjectId;
    fields: string[];
    previous: Partial<IWorkoutSet> | Record<string, unknown>;
}

export interface IWorkoutSession {
    receipts?: { id: string; signature: string }[];
    userId: Types.ObjectId;
    localDate?: string;
    scheduledDate?: string;
    startMode?: WorkoutStartMode;
    startRequestKey?: string;
    startRequestSignature?: string;
    planName?: string;
    workoutPlanId?: Types.ObjectId;
    planSnapshot?: IWorkoutPlanSnapshot;
    aiRecommendationLink?: WorkoutRecommendationLink;
    split: string;
    day: number;
    status: WorkoutStatus;
    exercises: IWorkoutSessionExercise[];
    cardio: ICardioSession[];
    startedAt: Date;
    completedAt?: Date;
    cancelledAt?: Date;
    pausedAt?: Date;
    resumedAt?: Date;
    pausedDurationMs?: number;
    correctedDurationSeconds?: number;
    pauseTransitionVersion?: number;
    notes?: string;
    feedback?: IWorkoutFeedback;
    corrections?: IWorkoutCorrection[];
    setRequests?: { key: string; signature: string }[];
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
    exerciseType?: ExerciseType;
    equipment?: Equipment;
    primaryMuscles?: MuscleGroup[];
    secondaryMuscles?: MuscleGroup[];
}

export interface IWorkoutPlanSnapshot {
    day: IWorkoutDay;
    exerciseMetadata: IWorkoutSnapshotExerciseMetadata[];
}
