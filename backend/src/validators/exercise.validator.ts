import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType
} from "../types/exercise.types.ts";


// Validate an optional enum query parameter
const validateEnum = <T extends string>(
    value: unknown,
    allowedValues: readonly T[],
    field: string
): T | undefined => {

    if (value === undefined) {
        return undefined;
    }

    const matchedValue = allowedValues.find(
        item => item === value
    );

    if (matchedValue === undefined) {
        throw new Error(`Invalid ${field}`);
    }

    return matchedValue;
};


// Validate exercise search and filters
export const validateExerciseFilters = (
    query: Record<string, unknown>
) => {

    const search = query.search;

    if (
        search !== undefined &&
        typeof search !== "string"
    ) {
        throw new Error("Invalid search query");
    }

    return {
        search: search?.trim(),

        muscleGroup: validateEnum(
            query.muscleGroup,
            Object.values(MuscleGroup),
            "muscle group"
        ),

        equipment: validateEnum(
            query.equipment,
            Object.values(Equipment),
            "equipment"
        ),

        exerciseType: validateEnum(
            query.exerciseType,
            Object.values(ExerciseType),
            "exercise type"
        ),

        trackingType: validateEnum(
            query.trackingType,
            Object.values(TrackingType),
            "tracking type"
        )
    };
};