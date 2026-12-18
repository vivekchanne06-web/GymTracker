import { getPreferences } from "./profile.service.ts";
import type { IWorkoutPlan } from "../types/workoutPlan.types.ts";
import WorkoutPlan from "../models/workoutPlan.model.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import { getExercisesBySlugs } from "./exercise.service.ts";

import { WorkoutStatus } from "../types/workoutSession.types.ts";

// Get the ordered workout split
export const getAllWorkoutPlans = async (userId: string) => {
    return await WorkoutPlan.find({ userId, archived: { $ne: true } })
        .sort({ day: 1 })
        .lean();
};

export async function nextPlan(userId: string) {
    const [plans, last] = await Promise.all([
        getAllWorkoutPlans(userId),
        WorkoutSession.findOne({ userId, status: WorkoutStatus.COMPLETED })
            .sort({ completedAt: -1, startedAt: -1 }).select("day").lean()
    ]);
    return plans.find(plan => plan.day > (last?.day ?? 0)) ?? plans[0] ?? null;
}

export async function savePlan(userId: string, day: number, input: IWorkoutPlan | undefined) {
    if (!Number.isSafeInteger(day) || day < 1 || typeof input?.name !== "string" ||
        typeof input.split !== "string" || !Array.isArray(input.exercises)) {
        throw new Error("Invalid workout plan");
    }
    if (await WorkoutSession.exists({ userId, day, status: WorkoutStatus.IN_PROGRESS })) {
        throw new Error("Complete or cancel your active workout first");
    }

    const { defaultRestSeconds } = await getPreferences(userId);
    const names = new Set<string>();
    const slugs = new Set<string>();
    const exercises = input.exercises.map(slot => {
        if (typeof slot?.name !== "string" || !Number.isInteger(slot.sets) ||
            !Array.isArray(slot.options) || names.has(slot.name.trim())) {
            throw new Error("Invalid exercise slot");
        }
        names.add(slot.name.trim());
        const options = slot.options.map(option => {
            if (typeof option?.exerciseSlug !== "string" ||
                (option.perSide !== undefined && typeof option.perSide !== "boolean") ||
                (option.restSeconds !== undefined && !Number.isInteger(option.restSeconds))) {
                throw new Error("Invalid exercise option");
            }
            const exerciseSlug = option.exerciseSlug.trim().toLowerCase();
            slugs.add(exerciseSlug);
            const { minReps, maxReps, minDuration, maxDuration, perSide, restSeconds } = option;
            if ([minReps, maxReps, minDuration, maxDuration].some(n => n !== undefined && !Number.isFinite(n)) ||
                (minReps !== undefined && maxReps !== undefined && minReps > maxReps) ||
                (minDuration !== undefined && maxDuration !== undefined && minDuration > maxDuration)) {
                throw new Error("Invalid exercise range");
            }
            return { exerciseSlug, minReps, maxReps, minDuration, maxDuration, perSide,
                restSeconds: restSeconds ?? defaultRestSeconds };
        });
        return { name: slot.name, sets: slot.sets, options };
    });
    const available = await getExercisesBySlugs(userId, [...slugs]);
    if (available.length !== slugs.size) {
        throw new Error("Invalid exercise slug");
    }

    const perSideBySlug = new Map(available.map(exercise => [exercise.slug, exercise.perSide ?? false]));
    for (const slot of exercises) {
        for (const option of slot.options) {
            option.perSide ??= perSideBySlug.get(option.exerciseSlug) ?? false;
        }
    }

    const { name, split, cardio } = input;
    const plan = await WorkoutPlan.findOne({ userId, day }) ?? new WorkoutPlan({ userId, day });
    plan.set({ name, split, exercises, cardio, archived: false });
    return plan.save();
}

export async function archivePlan(userId: string, day: number) {
    if (!Number.isSafeInteger(day) || day < 1) throw new Error("Invalid workout day");
    if (await WorkoutSession.exists({ userId, day, status: WorkoutStatus.IN_PROGRESS })) {
        throw new Error("Complete or cancel your active workout first");
    }
    const result = await WorkoutPlan.updateOne({ userId, day }, { $set: { archived: true } });
    if (!result.matchedCount) throw new Error("Workout plan not found");
}

export const getNextWorkoutPlan = async (userId: string) => {
    const plan = await nextPlan(userId);
    if (!plan) return null;

    const exerciseSlugs = plan.exercises.flatMap(slot =>
        slot.options.map(option => option.exerciseSlug)
    );

    const exercises = await getExercisesBySlugs(userId, exerciseSlugs, true);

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