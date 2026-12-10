import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType
} from "../../types/exercise.types.ts";

import type {
    IExercise
} from "../../types/exercise.types.ts";


export const testExercises: IExercise[] = [
    {
        name: "Barbell Bench Press",
        slug: "barbell-bench-press",
        primaryMuscles: [MuscleGroup.CHEST],
        secondaryMuscles: [
            MuscleGroup.SHOULDERS,
            MuscleGroup.TRICEPS
        ],
        equipment: Equipment.BARBELL,
        exerciseType: ExerciseType.COMPOUND,
        trackingType: TrackingType.WEIGHT_REPS,
        alternatives: ["dumbbell-bench-press"]
    },
    {
        name: "Dumbbell Bench Press",
        slug: "dumbbell-bench-press",
        primaryMuscles: [MuscleGroup.CHEST],
        secondaryMuscles: [
            MuscleGroup.SHOULDERS,
            MuscleGroup.TRICEPS
        ],
        equipment: Equipment.DUMBBELL,
        exerciseType: ExerciseType.COMPOUND,
        trackingType: TrackingType.WEIGHT_REPS,
        alternatives: ["barbell-bench-press"]
    },
    {
        name: "Barbell Squat",
        slug: "barbell-squat",
        primaryMuscles: [MuscleGroup.QUADS],
        secondaryMuscles: [
            MuscleGroup.GLUTES,
            MuscleGroup.HAMSTRINGS
        ],
        equipment: Equipment.BARBELL,
        exerciseType: ExerciseType.COMPOUND,
        trackingType: TrackingType.WEIGHT_REPS,
        alternatives: []
    }
];