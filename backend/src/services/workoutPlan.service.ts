import WorkoutPlan from "../models/workoutPlan.model.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import Exercise from "../models/exercise.model.ts";

import { WorkoutStatus } from "../types/workoutSession.types.ts";

// Get all four workout plans
export const getAllWorkoutPlans = async () => {
    return await WorkoutPlan.find()
        .sort({ day: 1 })
        .lean();
};

// Get the next workout day
export const getNextWorkoutDay = async (): Promise<number> => {

    const lastWorkout = await WorkoutSession.findOne({
        status: WorkoutStatus.COMPLETED
    })
        .sort({ completedAt: -1, startedAt: -1 })
        .lean();

    // First workout
    if (!lastWorkout) {
        return 1;
    }

    // Restart after Day 4
    if (lastWorkout.day === 4) {
        return 1;
    }

    return lastWorkout.day + 1;
};

// Get the next workout with exercise details
export const getNextWorkoutPlan = async () => {

    const day = await getNextWorkoutDay();

    const plan = await WorkoutPlan.findOne({ day }).lean();

    if (!plan) {
        throw new Error(`Workout plan for day ${day} not found`);
    }

    const exerciseSlugs = plan.exercises.flatMap(slot =>
        slot.options.map(option => option.exerciseSlug)
    );

    const exercises = await Exercise.find({
        slug: { $in: exerciseSlugs }
    }).lean();

    const exerciseMap = new Map(
        exercises.map(exercise => [
            exercise.slug,
            exercise
        ])
    );

    return {
        ...plan,

        exercises: plan.exercises.map(slot => {

            const defaultOption = slot.options[0];

            if (!defaultOption) {
                throw new Error(
                    `No exercise options found for ${slot.name}`
                );
            }

            return {
                ...slot,

                selectedExerciseSlug: defaultOption.exerciseSlug,

                options: slot.options.map(option => {

                    const exercise = exerciseMap.get(
                        option.exerciseSlug
                    );

                    if (!exercise) {
                        throw new Error(
                            `Exercise not found: ${option.exerciseSlug}`
                        );
                    }

                    return {
                        ...option,
                        exercise
                    };
                })
            };
        })
    };
};