import WorkoutSession from "../../models/workoutSession.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";

import {
    WorkoutStatus,
    type IWorkoutSessionExercise
} from "../../types/workoutSession.types.ts";

import {
    getNextWorkoutPlan,
    getNextWorkoutDay
} from "../workoutPlan.service.ts";

import {
    CalendarStatus,
    getTodayWorkoutStatus,
    isRestDay
} from "../workoutCalendar.service.ts";

import { getEditableSession } from "./session.helpers.ts";


// Get an unfinished workout
export const getActiveWorkout = async () => {
    return await WorkoutSession.findOne({
        status: WorkoutStatus.IN_PROGRESS
    })
        .sort({ startedAt: -1 })
        .lean();
};


// Start or resume workout
export const startWorkout = async () => {
    const activeWorkout = await getActiveWorkout();

    if (activeWorkout) {
        return activeWorkout;
    }

    if (isRestDay()) {
        throw new Error("Today is your rest day");
    }

    const today = await getTodayWorkoutStatus();

    if (today.status === CalendarStatus.COMPLETED) {
        throw new Error("Today's workout is already completed");
    }

    if (today.status === CalendarStatus.SKIPPED) {
        throw new Error("Today's workout is already skipped");
    }

    const plan = await getNextWorkoutPlan();

    const exercises: IWorkoutSessionExercise[] =
        plan.exercises.map(slot => {

            const selectedOption = slot.options[0];

            if (!selectedOption) {
                throw new Error(
                    `No exercise options found for ${slot.name}`
                );
            }

            return {
                exerciseSlug: selectedOption.exerciseSlug,
                slotName: slot.name,
                trackingType: selectedOption.exercise.trackingType,
                perSide: selectedOption.perSide,
                skipped: false,

                sets: Array.from(
                    { length: slot.sets },
                    (_, index) => ({
                        setNumber: index + 1,
                        completed: false
                    })
                )
            };
        });

    try {
        const session = await WorkoutSession.create({
            workoutPlanId: plan._id,
            split: plan.split,
            day: plan.day,
            status: WorkoutStatus.IN_PROGRESS,
            exercises,
            cardio: [],
            startedAt: new Date()
        });

        return session.toObject();

    } catch (error) {

        // Handle simultaneous workout creation requests
        if (
            error instanceof Error &&
            "code" in error &&
            error.code === 11000
        ) {
            const activeWorkout = await getActiveWorkout();

            if (activeWorkout) {
                return activeWorkout;
            }
        }

        throw error;
    }
};


// Manually skip today's workout
export const skipTodayWorkout = async (reason?: string) => {
    if (isRestDay()) {
        throw new Error("Today is already a rest day");
    }

    const today = await getTodayWorkoutStatus();

    if (today.status === CalendarStatus.COMPLETED) {
        throw new Error("Today's workout is already completed");
    }

    if (today.status === CalendarStatus.SKIPPED) {
        return today.session;
    }

    const activeWorkout = await getActiveWorkout();

    if (activeWorkout) {
        throw new Error(
            "Complete or cancel your active workout first"
        );
    }

    const day = await getNextWorkoutDay();

    const plan = await WorkoutPlan.findOne({ day });

    if (!plan) {
        throw new Error("Workout plan not found");
    }

    const session = await WorkoutSession.create({
        workoutPlanId: plan._id,
        split: plan.split,
        day: plan.day,
        status: WorkoutStatus.SKIPPED,
        exercises: [],
        cardio: [],
        startedAt: new Date(),
        skipReason: reason?.trim()
    });

    return session.toObject();
};


// Cancel an unfinished workout
export const cancelWorkout = async (sessionId: string) => {
    const session = await getEditableSession(sessionId);

    session.status = WorkoutStatus.CANCELLED;

    await session.save();

    return session.toObject();
};


// Complete workout
export const finishWorkout = async (
    sessionId: string,
    notes?: string
) => {
    const session = await getEditableSession(sessionId);

    const hasCompletedSet = session.exercises.some(
        exercise => exercise.sets.some(set => set.completed)
    );

    if (!hasCompletedSet) {
        throw new Error(
            "Complete at least one workout set before finishing"
        );
    }

    session.status = WorkoutStatus.COMPLETED;

    session.completedAt = new Date();

    if (notes !== undefined) {
        session.notes = notes.trim();
    }

    await session.save();

    return session.toObject();
};