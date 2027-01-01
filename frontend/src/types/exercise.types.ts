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
    ADDUCTORS: "Adductors",
    HIP: "Hip Flexors",
    CALVES: "Calves",
} as const;

export type MuscleGroup = (typeof MuscleGroup)[keyof typeof MuscleGroup];

// ==================== EQUIPMENT ====================

export const Equipment = {
    BARBELL: "Barbell",
    EZ_BAR: "EZ Bar",
    DUMBBELL: "Dumbbell",
    MACHINE: "Machine",
    CABLE: "Cable",
    BODYWEIGHT: "Bodyweight",
    KETTLEBELL: "Kettlebell",
    BAND: "Resistance Band",
    TREAD: "Treadmill",
    BIKE: "Stationary Bike",
    ROW: "Rowing Machine",
    ELLIPTICAL: "Elliptical",
    ROPE: "Jump Rope",
    STAIR: "Stair Climber",
    WEIGHT_PLATE: "Weight Plate",
    SMITH: "Smith Machine",
    PLATE_LOADED: "Plate-loaded Machine",
    SELECTORIZED: "Selectorized Machine",
    TRAP_BAR: "Trap Bar",
    LANDMINE: "Landmine",
    AIR_BIKE: "Air Bike",
    SKI_ERG: "Ski Erg",
    BICYCLE: "Bicycle",
    RINGS: "Rings",
    WHEEL: "Ab Wheel",
    POOL: "Pool",
} as const;

export type Equipment = (typeof Equipment)[keyof typeof Equipment];

// ==================== EXERCISE TYPES ====================

export const ExerciseType = {
    CARDIO: "Cardio",
    MOBILITY: "Mobility",
    COMPOUND: "Compound",
    ISOLATION: "Isolation",
    CALISTHENICS: "Calisthenics",
} as const;

export type ExerciseType = (typeof ExerciseType)[keyof typeof ExerciseType];

// ==================== TRACKING TYPES ====================

export const TrackingType = {
    DISTANCE: "Duration and Distance",
    RESISTANCE: "Duration and Resistance",
    BAND: "Resistance and Reps",
    WEIGHT_REPS: "Weight and Reps",
    REPS: "Reps",
    DURATION: "Duration",
    WEIGHT_DURATION: "Weight and Duration",
} as const;

export type TrackingType = (typeof TrackingType)[keyof typeof TrackingType];

// ==================== EXERCISE ====================

export interface IExercise {
    aliases?: string[];
    movementPattern?: string;
    difficulty?: string;
    instructions?: string[];
    perSide?: boolean;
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
