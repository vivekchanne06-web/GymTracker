import {
    getProfile
} from "./profile.service.ts";

import type {
    IWorkoutDay,
    IWorkoutProgram
} from "../types/workoutPlan.types.ts";

import WorkoutPlan, {
    WorkoutProgram
} from "../models/workoutPlan.model.ts";

import WorkoutSession from "../models/workoutSession.model.ts";

import {
    getExercisesBySlugs
} from "./exercise.service.ts";

import {
    WorkoutStatus
} from "../types/workoutSession.types.ts";

import {
    getNextScheduledWorkout
} from "./workoutSchedule.service.ts";


// Get the ordered legacy workout split
export const getAllWorkoutPlans = async (userId: string) => {
    return WorkoutPlan.find({
        userId,
        schemaVersion: { $ne: 2 },
        archived: { $ne: true }
    })
        .sort({ day: 1 })
        .lean();
};


// Determine the next legacy workout day
export async function nextPlan(userId: string) {
    const [plans, last] = await Promise.all([
        getAllWorkoutPlans(userId),

        WorkoutSession.findOne({
            userId,
            $or: [
                {
                    status: WorkoutStatus.COMPLETED,
                    advancesRotation: { $ne: false }
                },
                {
                    status: WorkoutStatus.SKIPPED,
                    advancesRotation: true
                }
            ],
            workoutPlanId: { $exists: true },
            workoutDayId: { $exists: false }
        })
            .sort({
                startedAt: -1,
                _id: -1
            })
            .select("day")
            .lean()
    ]);

    return plans.find(
        plan => plan.day > (last?.day ?? 0)
    ) ?? plans[0] ?? null;
}


// Create or update a legacy workout day



// Archive a legacy workout day



// Retrieve the user's active V2 workout program
async function getActiveProgram(userId: string) {
    const profile = await getProfile(userId);

    if (!profile?.activeWorkoutPlanId) {
        return null;
    }

    return WorkoutProgram.findOne({
        _id: profile.activeWorkoutPlanId,
        userId,
        schemaVersion: 2,
        isDraft: false,
        isArchived: false
    }).lean();
}


// Convert a V2 workout day into the existing API format
function toPlanView(
    program: Pick<IWorkoutProgram, "userId" | "days"> & {
        createdAt?: Date;
        updatedAt?: Date;
    },
    day: IWorkoutDay
) {
    return {
        _id: day._id,
        userId: program.userId,

        name: day.name,
        split: day.split ?? day.name,

        day: program.days.findIndex(
            item => String(item._id) === String(day._id)
        ) + 1,

        exercises: day.exercises,
        cardio: day.cardio,

        archived: false,

        createdAt: program.createdAt,
        updatedAt: program.updatedAt
    };
}


// Return active V2 workout days or legacy plans
export async function getVisibleWorkoutPlans(userId: string) {
    const program = await getActiveProgram(userId);

    if (!program) {
        return getAllWorkoutPlans(userId);
    }

    return program.days.map(
        day => toPlanView(program, day)
    );
}


// Retrieve the next workout with exercise details
export const getNextWorkoutPlan = async (userId: string,schedule?:Parameters<typeof getNextScheduledWorkout>[2]) => {
    const program = schedule ? schedule.program : await getActiveProgram(userId);

    const scheduled = program
        ? await getNextScheduledWorkout(userId,undefined,schedule)
        : null;

    const scheduledDay = scheduled?.day
        ? program?.days.find(
            day => String(day._id) === String(scheduled.day._id)
        )
        : undefined;

    const plan = program
        ? scheduledDay
            ? toPlanView(program, scheduledDay)
            : null
        : await nextPlan(userId);

    if (!plan) return null;

    const exerciseSlugs = plan.exercises.flatMap(slot =>
        slot.options.map(option => option.exerciseSlug)
    );

    const exercises = await getExercisesBySlugs(
        userId,
        exerciseSlugs,
        true
    );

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
