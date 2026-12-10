// ==================== MUSCLE GROUPS ====================

export const MuscleGroup = {
    SHOULDERS: "Shoulders",
    CHEST: "Chest",
    BACK: "Back",
    BICEPS: "Biceps",
    TRICEPS: "Triceps",
    FOREARMS: "Forearms",
    ABS: "Abs",
    GLUTES: "Glutes",
    QUADS: "Quads",
    HAMSTRINGS: "Hamstrings",
    CALVES: "Calves"
} as const;

export type MuscleGroup =
    typeof MuscleGroup[keyof typeof MuscleGroup];


// ==================== EQUIPMENT ====================

export const Equipment = {
    BARBELL: "Barbell",
    EZ_BAR: "EZ Bar",
    DUMBBELL: "Dumbbell",
    MACHINE: "Machine",
    CABLE: "Cable",
    BODYWEIGHT: "Bodyweight",
    WEIGHT_PLATE: "Weight Plate"
} as const;

export type Equipment =
    typeof Equipment[keyof typeof Equipment];


// ==================== EXERCISE TYPES ====================

export const ExerciseType = {
    COMPOUND: "Compound",
    ISOLATION: "Isolation",
    CALISTHENICS: "Calisthenics"
} as const;

export type ExerciseType =
    typeof ExerciseType[keyof typeof ExerciseType];


// ==================== TRACKING TYPES ====================

export const TrackingType = {
    WEIGHT_REPS: "Weight and Reps",
    REPS: "Reps",
    DURATION: "Duration",
    WEIGHT_DURATION: "Weight and Duration"
} as const;

export type TrackingType =
    typeof TrackingType[keyof typeof TrackingType];


// ==================== EXERCISE ====================

export interface IExercise {
    _id: string;

    name: string;
    slug: string;

    primaryMuscles: MuscleGroup[];
    secondaryMuscles: MuscleGroup[];

    equipment: Equipment;
    exerciseType: ExerciseType;
    trackingType: TrackingType;

    alternatives: string[];

    createdAt: string;
    updatedAt: string;
}


// ==================== EXERCISE FILTERS ====================

export interface ExerciseFilters {
    search?: string;
    muscleGroup?: MuscleGroup;
    equipment?: Equipment;
    exerciseType?: ExerciseType;
    trackingType?: TrackingType;
}