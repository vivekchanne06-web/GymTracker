import type { Types } from "mongoose";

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

export interface IProfile {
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
    preferences: Preferences;
    onboardingCompleted: boolean;
    activeWorkoutPlanId?: Types.ObjectId | null;
}