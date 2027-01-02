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

import { measurementProgress } from "./bodyMeasurementProgress.service.ts";
import { context,type Input } from "./analytics/query.ts";
import { goalProgress,meta,trainingReport } from "./analytics/report.ts";
import { getCurrentWorkoutSchedule } from "./workoutSchedule.service.ts";

export const getDashboard = async (userId: string,query:Input={}) => {
    if(query.asOf) throw new Error("Invalid dashboard cutoff");
    const c = await context(userId,query);
    const profile=c.profile;
    const [schedule,activeWorkout,workoutHistory,bodyComposition,bodyProgress,report] = await Promise.all([
        getCurrentWorkoutSchedule(userId,undefined,profile),
        getActiveWorkout(userId),
        getWorkoutHistory(userId,1,5,"performed"),
        getBodyComposition(userId,profile),
        measurementProgress(Object.keys(query).length ? c : {...c,dates:{}}),
        trainingReport(c)
    ]);
    const [today,calendar]=await Promise.all([
        getTodayWorkoutStatus(userId,undefined,schedule),getWorkoutCalendar(userId,schedule)
    ]);

    // Retrieve the next planned workout when no session is active
    const nextWorkoutPlan = activeWorkout
        ? null
        : await getNextWorkoutPlan(userId,schedule);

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
        activeProgram:schedule.program ? {id:schedule.program._id,name:schedule.program.name,version:schedule.program.version} : null,
        analytics:{...meta(c),...report,goals:goalProgress(c,report,bodyProgress)},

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
