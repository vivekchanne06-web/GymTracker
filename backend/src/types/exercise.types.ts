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
    CALVES = "Calves"
}

export enum Equipment {
    BARBELL = "Barbell",
    EZ_BAR = "EZ Bar",
    DUMBBELL = "Dumbbell",
    MACHINE = "Machine",
    CABLE = "Cable",
    BODYWEIGHT = "Bodyweight",
    WEIGHT_PLATE = "Weight Plate"
}


export enum ExerciseType {
    COMPOUND = "Compound",
    ISOLATION = "Isolation",
    CALISTHENICS = "Calisthenics"
}

export enum TrackingType {
    WEIGHT_REPS = "Weight and Reps",
    REPS = "Reps",
    DURATION = "Duration",
    WEIGHT_DURATION = "Weight and Duration"
}

export interface IExercise {
    name: string;
    slug: string;
    primaryMuscles: MuscleGroup[];
    secondaryMuscles: MuscleGroup[];
    equipment: Equipment;
    exerciseType: ExerciseType;
    trackingType: TrackingType;
    alternatives: string[];
}