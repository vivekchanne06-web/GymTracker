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
export const getDashboard = async () => {

    // Fetch independent dashboard data concurrently
    const [
        profile,
        today,
        activeWorkout,
        calendar,
        workoutHistory,
        bodyComposition,
        bodyProgress
    ] = await Promise.all([
        getProfile(),
        getTodayWorkoutStatus(),
        getActiveWorkout(),
        getWorkoutCalendar(),
        getWorkoutHistory(1, 5),
        getBodyComposition(),
        getBodyMeasurementProgress()
    ]);

    // Determine whether a new workout can be started
    const canStartWorkout =
        !activeWorkout &&
        today.status === CalendarStatus.READY;

    // Determine whether today's workout can be skipped
    const canSkipWorkout = canStartWorkout;

    // Load the upcoming workout plan
    const nextWorkoutPlan = !activeWorkout
        ? await getNextWorkoutPlan()
        : null;

    // Get latest completed workout
    const latestWorkout = workoutHistory.workouts[0];

    const latestWorkoutSummary = latestWorkout
        ? await getWorkoutSummary(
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

    // Return complete dashboard data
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