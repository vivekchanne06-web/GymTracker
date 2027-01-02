import type { Types } from "mongoose";

export enum MuscleGroup {
    SHOULDERS = "Shoulders",
    CHEST = "Chest",
    BACK = "Back",
    BICEPS = "Biceps",
    TRICEPS = "Triceps",
    FOREARMS = "Forearms",
    ABS = "Abs",
    GLUTES = "Glutes",
    QUADS = "Quads",
    HAMSTRINGS = "Hamstrings",
    CALVES = "Calves",
    ADDUCTORS = "Adductors",
    HIP_FLEXORS = "Hip Flexors"
}

export enum Equipment {
    SMITH = "Smith Machine",
    PLATE_LOADED = "Plate-loaded Machine",
    SELECTORIZED = "Selectorized Machine",
    TRAP_BAR = "Trap Bar",
    LANDMINE = "Landmine",
    AIR_BIKE = "Air Bike",
    SKI_ERG = "Ski Erg",
    BICYCLE = "Bicycle",
    RINGS = "Rings",
    WHEEL = "Ab Wheel",
    POOL = "Pool",
    BARBELL = "Barbell",
    EZ_BAR = "EZ Bar",
    DUMBBELL = "Dumbbell",
    MACHINE = "Machine",
    CABLE = "Cable",
    BODYWEIGHT = "Bodyweight",
    WEIGHT_PLATE = "Weight Plate",
    KETTLEBELL = "Kettlebell",
    RESISTANCE_BAND = "Resistance Band",
    TREADMILL = "Treadmill",
    STATIONARY_BIKE = "Stationary Bike",
    ROWING_MACHINE = "Rowing Machine",
    ELLIPTICAL = "Elliptical",
    JUMP_ROPE = "Jump Rope",
    STAIR_CLIMBER = "Stair Climber"
}


export enum ExerciseType {
    COMPOUND = "Compound",
    ISOLATION = "Isolation",
    CALISTHENICS = "Calisthenics",
    CARDIO = "Cardio",
    MOBILITY = "Mobility"
}

export enum ExerciseCategory {
    STRENGTH = "Strength",
    CALISTHENICS = "Calisthenics",
    CARDIO = "Cardio",
    MOBILITY = "Mobility"
}

export enum MovementPattern {
    HORIZONTAL_PUSH = "Horizontal Push",
    VERTICAL_PUSH = "Vertical Push",
    HORIZONTAL_PULL = "Horizontal Pull",
    VERTICAL_PULL = "Vertical Pull",
    SQUAT = "Squat",
    HINGE = "Hinge",
    LUNGE = "Lunge",
    HIP_EXTENSION = "Hip Extension",
    HIP_ABDUCTION = "Hip Abduction",
    HIP_ADDUCTION = "Hip Adduction",
    KNEE_FLEXION = "Knee Flexion",
    KNEE_EXTENSION = "Knee Extension",
    PLANTAR_FLEXION = "Plantar Flexion",
    SHOULDER_FLEXION = "Shoulder Flexion",
    SHOULDER_ABDUCTION = "Shoulder Abduction",
    SHOULDER_ADDUCTION = "Shoulder Adduction",
    SHOULDER_ELEVATION = "Shoulder Elevation",
    ELBOW_FLEXION = "Elbow Flexion",
    ELBOW_EXTENSION = "Elbow Extension",
    WRIST_FLEXION = "Wrist Flexion",
    WRIST_EXTENSION = "Wrist Extension",
    CORE_FLEXION = "Core Flexion",
    CORE_STABILITY = "Core Stability",
    CARRY = "Carry",
    LOCOMOTION = "Locomotion",
    STRETCH = "Stretch",
    ROTATION = "Rotation"
}

export enum Difficulty {
    BEGINNER = "Beginner",
    INTERMEDIATE = "Intermediate",
    ADVANCED = "Advanced"
}

export enum TrackingType {
    WEIGHT_REPS = "Weight and Reps",
    REPS = "Reps",
    DURATION = "Duration",
    WEIGHT_DURATION = "Weight and Duration",
    DURATION_DISTANCE = "Duration and Distance",
    DURATION_RESISTANCE = "Duration and Resistance",
    RESISTANCE_REPS = "Resistance and Reps"
}

export interface IExercise {
    aliases?: string[];
    name: string;
    slug: string;
    primaryMuscles: MuscleGroup[];
    secondaryMuscles: MuscleGroup[];
    equipment: Equipment;
    exerciseType: ExerciseType;
    trackingType: TrackingType;
    alternatives: string[];
    // New metadata is optional on legacy shared records until reseeding.
    category?: ExerciseCategory;
    movementPattern?: MovementPattern;
    difficulty?: Difficulty;
    instructions?: string[];
    perSide?: boolean;
    isActive?: boolean;
}

export interface ICustomExercise extends IExercise {
    userId: Types.ObjectId;
    normalizedName: string;
    isArchived: boolean;
}

export function needsDevice(equipment?: Equipment | null) {
    return !!equipment && [Equipment.MACHINE, Equipment.CABLE, Equipment.SMITH, Equipment.PLATE_LOADED,
        Equipment.SELECTORIZED, Equipment.LANDMINE].includes(equipment);
}
