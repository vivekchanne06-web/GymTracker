import type { Types } from "mongoose";
import type { MuscleGroup } from "./exercise.types.ts";
import type { WorkoutLoadBasis } from "./workoutSession.types.ts";
export enum WorkoutSplit {
    CHEST_SHOULDERS = "Chest + Shoulders",
    BACK = "Back + Rear Delts",
    LEGS_ABS = "Legs + Abs",
    ARMS = "Biceps + Triceps + Forearms"
}

export enum CardioType {
    TREADMILL = "Treadmill",
    WALKING = "Walking",
    JOGGING = "Jogging",
    RUNNING = "Running",
    CYCLING = "Cycling",
    ELLIPTICAL = "Elliptical",
    JUMP_ROPE = "Jump Rope",
    STAIR_CLIMBER = "Stair Climber"
}

export enum CardioIntensity {
    LOW = "Low",
    MODERATE = "Moderate",
    HIGH = "High"
}

// Owner-declared equipment availability for this planned option, not a
// measured strength record or a target. No implicit/default increments.
export interface IPlannedLoadProgression {
    equipmentContextId: string;
    unit: "kg" | "lb";
    basis: WorkoutLoadBasis;
    increment: number;
    maxLoad: number;
    implementCount: 1 | 2 | null;
}

export interface IWorkoutExerciseOption {
    exerciseSlug: string;
    minReps?: number;
    maxReps?: number;
    minDuration?: number;
    maxDuration?: number;
    restSeconds: number;
    perSide: boolean;
    targetWeight?: number;
    targetDistance?: number;
    targetResistance?: number;
    loadProgression?: IPlannedLoadProgression;
}

export interface IWorkoutExercise {
    name: string;
    sets: number;
    options: IWorkoutExerciseOption[];
    warmupSets?: number;
}

export interface ICardioOption {
    type: CardioType;
    intensity: CardioIntensity;
    durationMinutes?: number;
    speed?: number;
    incline?: number;
    resistance?: number;
}

export interface ICardioRoutine {
    options: ICardioOption[];
}

export interface IWorkoutPlan {
    archived?: boolean;
    userId: Types.ObjectId;
    name: string;
    split: string;
    day: number;
    exercises: IWorkoutExercise[];
    cardio?: ICardioRoutine;
    schemaVersion?: number;
}

export enum WorkoutPlanSource {
    MANUAL = "manual",
    TEMPLATE = "template",
    AI = "ai"
}

export enum WorkoutScheduleMode {
    FIXED_WEEKLY = "fixed-weekly",
    ROTATION = "rotation",
    FLEXIBLE_WEEKLY = "flexible-weekly"
}

export interface IWorkoutDay {
    _id: Types.ObjectId;
    name: string;
    split?: string;
    muscleGroups: MuscleGroup[];
    exercises: IWorkoutExercise[];
    cardio?: ICardioRoutine;
}

export interface IWeekdayAssignment {
    weekday: number;
    workoutDayId: Types.ObjectId;
}

export interface IWorkoutSchedule {
    mode: WorkoutScheduleMode;
    weekdays: IWeekdayAssignment[];
    advanceOnSkip: boolean;
    paused: boolean;
}

export interface IWorkoutProgram {
    userId: Types.ObjectId;
    name: string;
    description?: string;

    source: WorkoutPlanSource;
    templateId?: string;
    templateVersion?: number;

    days: IWorkoutDay[];
    schedule: IWorkoutSchedule;

    isDraft: boolean;
    isArchived: boolean;

    version: number;
    schemaVersion: number;
    legacyDayIds?: Types.ObjectId[];
}