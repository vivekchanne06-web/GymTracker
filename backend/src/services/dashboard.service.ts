import {
    getActiveWorkout
} from "./workoutSession.service.ts";

import {
    getNextWorkoutPlan
} from "./workoutPlan.service.ts";

import {
    getTodayWorkoutStatus,
    getWorkoutCalendar,
    CalendarStatus
} from "./workoutCalendar.service.ts";

import {
    getWorkoutHistory
} from "./workoutHistory.service.ts";

import {
    getWorkoutSummary
} from "./workoutSummary.service.ts";

import {
    getBodyComposition
} from "./bodyComposition.service.ts";

import {
    getBodyMeasurementProgress
} from "./bodyMeasurementProgress.service.ts";

import {
    getProfile
} from "./profile.service.ts";


// Get complete dashboard information
export const getDashboard = async (userId: string) => {
    const [
        profile,
        today,
        activeWorkout,
        calendar,
        workoutHistory,
        bodyComposition,
        bodyProgress
    ] = await Promise.all([
        getProfile(userId),
        getTodayWorkoutStatus(userId),
        getActiveWorkout(userId),
        getWorkoutCalendar(userId),
        getWorkoutHistory(userId, 1, 5),
        getBodyComposition(userId),
        getBodyMeasurementProgress(userId)
    ]);

    // Retrieve the next planned workout when no session is active
    const nextWorkoutPlan = activeWorkout
        ? null
        : await getNextWorkoutPlan(userId);

    // Allow planned and freestyle workouts
    const canStartWorkout =
        !activeWorkout &&
        today.scheduledStatus === CalendarStatus.READY;

    const canSkipWorkout = canStartWorkout;

    // Get latest completed workout
    const latestWorkout = workoutHistory.workouts[0];

    const latestWorkoutSummary = latestWorkout
        ? await getWorkoutSummary(
            userId,
            latestWorkout._id.toString()
        )
        : null;

    // Calculate attendance statistics
    const completedDays = calendar.filter(
        day => day.status === CalendarStatus.COMPLETED
    ).length;

    const skippedDays = calendar.filter(
        day =>
            day.status === CalendarStatus.SKIPPED ||
            day.status === CalendarStatus.AUTO_SKIPPED
    ).length;

    const cancelledDays = calendar.filter(
        day => day.status === CalendarStatus.CANCELLED
    ).length;

    const restDays = calendar.filter(
        day => day.status === CalendarStatus.REST_DAY
    ).length;

    return {
        profile,

        today: {
            date: today.date,
            status: today.status,
            canStartWorkout,
            canSkipWorkout,
            canResumeWorkout: Boolean(activeWorkout)
        },

        activeWorkout,
        nextWorkoutPlan,

        attendance: {
            completedDays,
            skippedDays,
            cancelledDays,
            restDays,
            calendar
        },

        recentWorkouts: workoutHistory.workouts,
        latestWorkoutSummary,

        bodyComposition,
        bodyProgress
    };
};
