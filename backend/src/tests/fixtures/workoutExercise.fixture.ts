import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType
} from "../../types/exercise.types.ts";

import type {
    IExercise
} from "../../types/exercise.types.ts";

import { testExercises } from "./exercise.fixture.ts";


export const testWorkoutExercises: IExercise[] = [
    ...testExercises,

    {
        name: "Lat Pulldown",
        slug: "lat-pulldown",
        primaryMuscles: [MuscleGroup.BACK],
        secondaryMuscles: [MuscleGroup.BICEPS],
        equipment: Equipment.CABLE,
        exerciseType: ExerciseType.COMPOUND,
        trackingType: TrackingType.WEIGHT_REPS,
        alternatives: []
    },
    {
        name: "Dumbbell Hammer Curl",
        slug: "dumbbell-hammer-curl",
        primaryMuscles: [MuscleGroup.BICEPS],
        secondaryMuscles: [MuscleGroup.FOREARMS],
        equipment: Equipment.DUMBBELL,
        exerciseType: ExerciseType.ISOLATION,
        trackingType: TrackingType.WEIGHT_REPS,
        alternatives: []
    }
];