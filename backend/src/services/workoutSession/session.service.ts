import WorkoutSession from "../../models/workoutSession.model.ts";

import { isObjectIdOrHexString } from "mongoose";

import {
    WorkoutStatus,
    type IWorkoutSessionExercise
} from "../../types/workoutSession.types.ts";

import {
    getNextWorkoutPlan,
    nextPlan
} from "../workoutPlan.service.ts";

import {
    CalendarStatus,
    getTodayWorkoutStatus
} from "../workoutCalendar.service.ts";

import { getEditableSession, MAX_SETS_PER_EXERCISE } from "./session.helpers.ts";


// Get an unfinished workout
export const getActiveWorkout = async (userId: string) => {
    if (!isObjectIdOrHexString(userId)) {
        throw new Error("Invalid user identity");
    }

    return await WorkoutSession.findOne({
        userId,
        status: WorkoutStatus.IN_PROGRESS
    })
        .sort({ startedAt: -1 })
        .lean();
};


// Start or resume workout
export const startWorkout = async (userId: string) => {
    const activeWorkout = await getActiveWorkout(userId);

    if (activeWorkout) {
        return activeWorkout;
    }

    const today = await getTodayWorkoutStatus(userId);
    if (today.status === CalendarStatus.REST_DAY) {
        throw new Error("Today is your rest day");
    }

    if (today.status === CalendarStatus.COMPLETED) {
        throw new Error("Today's workout is already completed");
    }

    if (today.status === CalendarStatus.SKIPPED) {
        throw new Error("Today's workout is already skipped");
    }

    const plan = await getNextWorkoutPlan(userId);

    if (!plan) throw new Error("Workout plan not found");

    const exercises: IWorkoutSessionExercise[] =
        plan.exercises.map(slot => {

            if (!Number.isInteger(slot.sets) || slot.sets < 1 || slot.sets > MAX_SETS_PER_EXERCISE) {
                throw new Error("Invalid number of sets");
            }
            const selectedOption = slot.options[0];

            if (!selectedOption) {
                throw new Error(
                    `No exercise options found for ${slot.name}`
                );
            }

            return {
                exerciseSlug: selectedOption.exerciseSlug,
                exerciseName: selectedOption.exercise.name,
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
            userId,
            workoutPlanId: plan._id,
            localDate: today.date,
            planName: plan.name,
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
            const activeWorkout = await getActiveWorkout(userId);

            if (activeWorkout) {
                return activeWorkout;
            }
        }

        throw error;
    }
};


// Manually skip today's workout
export const skipTodayWorkout = async (
    userId: string,
    reason?: string
) => {
    if (!isObjectIdOrHexString(userId)) {
        throw new Error("Invalid user identity");
    }

    const today = await getTodayWorkoutStatus(userId);
    if (today.status === CalendarStatus.REST_DAY) {
        throw new Error("Today is already a rest day");
    }

    if (today.status === CalendarStatus.COMPLETED) {
        throw new Error("Today's workout is already completed");
    }

    if (today.status === CalendarStatus.SKIPPED) {
        return today.session;
    }

    const activeWorkout = await getActiveWorkout(userId);

    if (activeWorkout) {
        throw new Error(
            "Complete or cancel your active workout first"
        );
    }

    const plan = await nextPlan(userId);

    if (!plan) {
        throw new Error("Workout plan not found");
    }

    const session = await WorkoutSession.create({
        userId,
        workoutPlanId: plan._id,
        localDate: today.date,
        planName: plan.name,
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
export const cancelWorkout = async (
    userId: string,
    sessionId: string
) => {
    const session = await getEditableSession(userId, sessionId);

    session.status = WorkoutStatus.CANCELLED;

    await session.save();

    return session.toObject();
};


// Complete workout
export const finishWorkout = async (
    userId: string,
    sessionId: string,
    notes?: string
) => {
    const session = await getEditableSession(userId, sessionId);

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