// ==================== FITNESS GOALS ====================

export const FitnessGoal = {
    FAT_LOSS: "Fat Loss",
    MUSCLE_GAIN: "Muscle Gain",
    STRENGTH: "Strength",
    ENDURANCE: "Endurance",
    CALISTHENICS: "Calisthenics",
    MAINTENANCE: "Maintenance"
} as const;

export type FitnessGoal =
    typeof FitnessGoal[keyof typeof FitnessGoal];


// ==================== GENDER ====================

export const Gender = {
    MALE: "Male",
    FEMALE: "Female"
} as const;

export type Gender =
    typeof Gender[keyof typeof Gender];


// ==================== PROFILE ====================

export interface IProfile {
    _id: string;

    name: string;
    dateOfBirth: string;
    gender?: Gender;

    height?: number;

    fitnessGoals: FitnessGoal[];

    targetWeight?: number;
    targetWaist?: number;

    trainingDaysPerWeek: number;
    trainingStartedAt?: string;

    createdAt: string;
    updatedAt: string;
}


// ==================== PROFILE REQUEST ====================

export interface ProfileInput {
    name: string;
    dateOfBirth: string;
    gender?: Gender;

    height?: number | null;

    fitnessGoals: FitnessGoal[];

    targetWeight?: number;
    targetWaist?: number;

    trainingDaysPerWeek?: number;
}