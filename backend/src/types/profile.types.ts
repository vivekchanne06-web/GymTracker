import type { Types } from "mongoose";
import type { Equipment, ExerciseType, TrackingType } from "./exercise.types.ts";
import type { WorkoutLoadBasis } from "./workoutSession.types.ts";

export enum FitnessGoal {
    FAT_LOSS = "Fat Loss",
    MUSCLE_GAIN = "Muscle Gain",
    STRENGTH = "Strength",
    ENDURANCE = "Endurance",
    CALISTHENICS = "Calisthenics",
    MAINTENANCE = "Maintenance"
}

export enum Gender {
    MALE = "Male",
    FEMALE = "Female"
}

export interface Preferences {
    timezone: string;
    units: "metric" | "imperial";
    restDays: number[];
    defaultRestSeconds: number;
    preferredSplit?: string;
    preferAiSplit: boolean;
    cardio: string[];
}

export interface ScheduleEpoch {
    recordedAt: Date;
    effectiveDate: string;
    timezone: string;
    restDays: number[];
    target: number;
    programId?: Types.ObjectId;
    version?: number;
    mode?: string;
    weekdays: number[];
    paused: boolean;
}
// One provisional reading, never a workout set or a calculated record.
export interface PreviousStrengthEntry {
    exerciseSlug: string;
    source: "self-reported";
    trackingType: TrackingType;
    equipment: Equipment;
    exerciseType: ExerciseType;
    perSide: boolean;
    performedOn?: string;
    weight?: number;
    loadUnit?: "kg" | "lb";
    loadBasis?: WorkoutLoadBasis;
    reps?: number;
    durationSeconds?: number;
    distanceKm?: number;
    resistance?: number;
}

export interface IProfile {
    scheduleHistory?: ScheduleEpoch[];
    userId: Types.ObjectId;
    name?: string;
    dateOfBirth?: Date;
    gender?: Gender;
    height?: number;
    fitnessGoals: FitnessGoal[];
    targetWeight?: number;
    targetWaist?: number;
    trainingDaysPerWeek: number;
    trainingStartedAt?: Date;
    lifestyle?: string;
    activityLevel?: string;
    trainingExperience?: string;
    availableEquipment: string[];
    trainingPreferences?: string;
    existingRoutine?: string;
    previousStrength?: string;
    previousStrengthEntries?: PreviousStrengthEntry[];
    preferences: Preferences;
    onboardingCompleted: boolean;
    setupSections?: string[];
    activeWorkoutPlanId?: Types.ObjectId | null;
}
