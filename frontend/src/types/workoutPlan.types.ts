import type { IExercise } from "./exercise.types";


// ==================== WORKOUT SPLIT ====================

export const WorkoutSplit = {
    CHEST_SHOULDERS: "Chest + Shoulders",
    BACK: "Back + Rear Delts",
    LEGS_ABS: "Legs + Abs",
    ARMS: "Biceps + Triceps + Forearms"
} as const;

export type WorkoutSplit =
    typeof WorkoutSplit[keyof typeof WorkoutSplit];


// ==================== CARDIO TYPE ====================

export const CardioType = {
    TREADMILL: "Treadmill",
    WALKING: "Walking",
    JOGGING: "Jogging",
    RUNNING: "Running",
    CYCLING: "Cycling",
    ELLIPTICAL: "Elliptical",
    JUMP_ROPE: "Jump Rope",
    STAIR_CLIMBER: "Stair Climber"
} as const;

export type CardioType =
    typeof CardioType[keyof typeof CardioType];


// ==================== CARDIO INTENSITY ====================

export const CardioIntensity = {
    LOW: "Low",
    MODERATE: "Moderate",
    HIGH: "High"
} as const;

export type CardioIntensity =
    typeof CardioIntensity[keyof typeof CardioIntensity];


// ==================== WORKOUT EXERCISE OPTION ====================

export interface IWorkoutExerciseOption {
    exerciseSlug: string;

    minReps?: number;
    maxReps?: number;

    minDuration?: number;
    maxDuration?: number;

    restSeconds: number;
    perSide: boolean;
}


// ==================== WORKOUT EXERCISE ====================

export interface IWorkoutExercise {
    name: string;
    sets: number;
    options: IWorkoutExerciseOption[];
}


// ==================== CARDIO OPTION ====================

export interface ICardioOption {
    type: CardioType;
    intensity: CardioIntensity;

    durationMinutes?: number;
    speed?: number;
    incline?: number;
    resistance?: number;
}


// ==================== CARDIO ROUTINE ====================

export interface ICardioRoutine {
    options: ICardioOption[];
}


// ==================== WORKOUT PLAN ====================

export interface IWorkoutPlan {
    _id: string;

    name: string;
    split: WorkoutSplit;
    day: number;

    exercises: IWorkoutExercise[];
    cardio?: ICardioRoutine;

    createdAt: string;
    updatedAt: string;
}


// ==================== POPULATED EXERCISE OPTION ====================

export interface IPopulatedWorkoutExerciseOption
    extends IWorkoutExerciseOption {

    exercise: IExercise;
}


// ==================== POPULATED WORKOUT EXERCISE ====================

export interface IPopulatedWorkoutExercise
    extends IWorkoutExercise {

    selectedExerciseSlug: string;

    options: IPopulatedWorkoutExerciseOption[];
}


// ==================== NEXT WORKOUT PLAN ====================

export interface INextWorkoutPlan
    extends IWorkoutPlan {

    exercises: IPopulatedWorkoutExercise[];
}