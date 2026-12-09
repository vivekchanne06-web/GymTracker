import Exercise from "../models/exercise.model.ts";

import type {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType
} from "../types/exercise.types.ts";

interface ExerciseFilters {
    search?: string;
    muscleGroup?: MuscleGroup;
    equipment?: Equipment;
    exerciseType?: ExerciseType;
    trackingType?: TrackingType;
}

export const getAllExercises = async (
    filters: ExerciseFilters = {}
) => {
    const {
        search,
        muscleGroup,
        equipment,
        exerciseType,
        trackingType
    } = filters;

    const query = Exercise.find();

    if (search?.trim()) {
        const escapedSearch = search
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        query.where("name").regex(
            new RegExp(escapedSearch, "i")
        );
    }

    if (muscleGroup) {
        query.or([
            { primaryMuscles: muscleGroup },
            { secondaryMuscles: muscleGroup }
        ]);
    }

    if (equipment) {
        query.where("equipment").equals(equipment);
    }

    if (exerciseType) {
        query.where("exerciseType").equals(exerciseType);
    }

    if (trackingType) {
        query.where("trackingType").equals(trackingType);
    }

    return await query.sort({ name: 1 }).lean();
};

export const getExerciseBySlug = async (slug: string) => {
    return await Exercise.findOne({
        slug: slug.trim().toLowerCase()
    }).lean();
};

export const getExerciseAlternatives = async (slug: string) => {
    const exercise = await getExerciseBySlug(slug);

    if (!exercise) {
        return null;
    }

    return await Exercise.find({
        slug: { $in: exercise.alternatives }
    })
        .sort({ name: 1 })
        .lean();
};