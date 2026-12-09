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

export interface IProfile {
    name: string;
    dateOfBirth: Date;
    gender?: Gender;
    height: number;
    fitnessGoals: FitnessGoal[];
    targetWeight?: number;
    targetWaist?: number;
    trainingDaysPerWeek: number;
    trainingStartedAt?: Date;
}