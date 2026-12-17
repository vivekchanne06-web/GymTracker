import type { Types } from "mongoose";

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

export interface IWorkoutExerciseOption {
    exerciseSlug: string;
    minReps?: number;
    maxReps?: number;
    minDuration?: number;
    maxDuration?: number;
    restSeconds: number;
    perSide: boolean;
}

export interface IWorkoutExercise {
    name: string;
    sets: number;
    options: IWorkoutExerciseOption[];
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
}