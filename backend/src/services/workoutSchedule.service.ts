import {
    WorkoutScheduleMode,
    type IWorkoutDay,
    type IWorkoutProgram
} from "../types/workoutPlan.types.ts";

import {
    WorkoutStatus,
    WorkoutSkipAction,
    scheduledWorkoutStatuses
} from "../types/workoutSession.types.ts";

import WorkoutSession from "../models/workoutSession.model.ts";
import { WorkoutProgram } from "../models/workoutPlan.model.ts";

import {
    getProfile,
    getPreferences
} from "./profile.service.ts";

import {
    getLocalDate,
    getLocalWeekday,
    getWeekBounds,
    addLocalDays,
    isLocalDate
} from "../utils/workoutDate.ts";


export enum ScheduleStatus {
    WORKOUT = "workout",
    REST = "rest",
    PAUSED = "paused",
    FREESTYLE = "freestyle",
    WEEKLY_TARGET_REACHED = "weekly-target-reached",
    NO_WORKOUT = "no-workout",
    RESCHEDULED = "rescheduled"
}


interface ScheduleContext {
    restDays: number[];
    trainingDaysPerWeek: number;
    completedThisWeek: number;
    lastAdvancedDayId?: string;
    rescheduledWorkout?: {
        date: string;
        workoutDayId: string;
    };
}


// Determine the next workout day in a rotation.
export function getNextRotationDay(
    days: IWorkoutDay[],
    lastAdvancedDayId?: string
): IWorkoutDay | null {
    if (!days.length) return null;

    const index = days.findIndex(
        day => String(day._id) === lastAdvancedDayId
    );

    return days[(index + 1) % days.length] ?? null;
}


// Resolve the scheduled workout for a local calendar date.
export function resolveScheduledWorkout(
    date: string,
    program: Pick<IWorkoutProgram, "days" | "schedule"> | null,
    context: ScheduleContext
): {
    status: ScheduleStatus;
    day: IWorkoutDay | null;
} {
    // Paused schedules.
    if (program?.schedule.paused) {
        return {
            status: ScheduleStatus.PAUSED,
            day: null
        };
    }

    const weekday = getLocalWeekday(date);

    // User-configured rest days.
    if (context.restDays.includes(weekday)) {
        return {
            status: ScheduleStatus.REST,
            day: null
        };
    }

    // Freestyle training.
    if (!program) {
        return {
            status: ScheduleStatus.FREESTYLE,
            day: null
        };
    }

    // Rescheduled workouts.
    const rescheduled = context.rescheduledWorkout;

    if (rescheduled) {
        const day = program.days.find(
            day => String(day._id) === rescheduled.workoutDayId
        );

        if (day) {
            if (date === rescheduled.date) {
                return {
                    status: ScheduleStatus.WORKOUT,
                    day
                };
            }

            if (
                date < rescheduled.date &&
                program.schedule.mode !== WorkoutScheduleMode.FIXED_WEEKLY
            ) {
                return {
                    status: ScheduleStatus.RESCHEDULED,
                    day: null
                };
            }
        }
    }

    // Fixed weekly scheduling.
    if (program.schedule.mode === WorkoutScheduleMode.FIXED_WEEKLY) {
        const assignment = program.schedule.weekdays.find(
            item => item.weekday === weekday
        );

        const day = assignment
            ? program.days.find(
                day => String(day._id) === String(assignment.workoutDayId)
            ) ?? null
            : null;

        return {
            status: day
                ? ScheduleStatus.WORKOUT
                : ScheduleStatus.REST,
            day
        };
    }

    // Flexible weekly target.
    if (
        program.schedule.mode === WorkoutScheduleMode.FLEXIBLE_WEEKLY &&
        context.completedThisWeek >= context.trainingDaysPerWeek
    ) {
        return {
            status: ScheduleStatus.WEEKLY_TARGET_REACHED,
            day: null
        };
    }

    // Rotation-based scheduling.
    const day = getNextRotationDay(
        program.days,
        context.lastAdvancedDayId
    );

    return {
        status: day
            ? ScheduleStatus.WORKOUT
            : ScheduleStatus.NO_WORKOUT,
        day
    };
}


// Count completed training dates in the user's local week.
async function countCompletedWorkouts(
    userId: string,
    date: string,
    timezone: string
) {
    const { start, endExclusive } = getWeekBounds(date);

    const sessions = await WorkoutSession.find({
        userId,
        status: WorkoutStatus.COMPLETED,
        $or: [
            {
                localDate: {
                    $gte: start,
                    $lt: endExclusive
                }
            },
            {
                startedAt: {
                    $gte: new Date(addLocalDays(start, -2)),
                    $lt: new Date(addLocalDays(endExclusive, 2))
                }
            }
        ]
    })
        .select("localDate startedAt timezone")
        .lean();

    const completedDates = new Set<string>();

    for (const session of sessions) {
        const workoutDate = isLocalDate(session.localDate)
            ? session.localDate
            : getLocalDate(session.timezone ?? timezone, session.startedAt);

        if (
            workoutDate >= start &&
            workoutDate < endExclusive
        ) {
            completedDates.add(workoutDate);
        }
    }

    return completedDates.size;
}


// Retrieve the authenticated user's current workout schedule.
export async function getCurrentWorkoutSchedule(
    userId: string,
    now = new Date(),
    suppliedProfile?:Awaited<ReturnType<typeof getProfile>>
) {
    const profile = suppliedProfile === undefined ? await getProfile(userId) : suppliedProfile;

    const preferences =
        profile?.preferences ?? await getPreferences(userId);

    const { timezone, restDays } = preferences;

    const date = getLocalDate(timezone, now);

    const program = profile?.activeWorkoutPlanId
        ? await WorkoutProgram.findOne({
            _id: profile.activeWorkoutPlanId,
            userId,
            schemaVersion: 2,
            isDraft: false,
            isArchived: false
        }).lean()
        : null;


    const [
        completedThisWeek,
        lastWorkout,
        pendingReschedule
    ] = await Promise.all([

        // Weekly workout completion count.
        countCompletedWorkouts(userId, date, timezone),

        // Last workout that advanced the active program's rotation.
        program
            ? WorkoutSession.findOne({
                userId,
                workoutPlanId: {
                    $in: [
                        program._id,
                        ...(program.legacyDayIds ?? [])
                    ]
                },
                $or: [
                    {
                        status: WorkoutStatus.COMPLETED,
                        advancesRotation: { $ne: false }
                    },
                    {
                        status: WorkoutStatus.SKIPPED,
                        advancesRotation: true
                    }
                ]
            })
                .sort({ startedAt: -1, _id: -1 })
                .select("workoutDayId workoutPlanId")
                .lean()
            : Promise.resolve(null),

        // Pending rescheduled workout.
        program
            ? WorkoutSession.findOne({
                userId,
                workoutPlanId: program._id,
                status: WorkoutStatus.SKIPPED,
                skipAction: WorkoutSkipAction.RESCHEDULE,
                rescheduledTo: { $gte: date }
            })
                .sort({ startedAt: -1, _id: -1 })
                .select("workoutDayId rescheduledTo")
                .lean()
            : Promise.resolve(null)
    ]);


    const previousDayId =
        lastWorkout?.workoutDayId ?? lastWorkout?.workoutPlanId;


    const context: ScheduleContext = {
        restDays,

        trainingDaysPerWeek:
            profile?.trainingDaysPerWeek ?? 3,

        completedThisWeek,

        lastAdvancedDayId: previousDayId
            ? String(previousDayId)
            : undefined,

        rescheduledWorkout:
            pendingReschedule?.workoutDayId &&
            isLocalDate(pendingReschedule.rescheduledTo)
                ? {
                    date: pendingReschedule.rescheduledTo,
                    workoutDayId: String(
                        pendingReschedule.workoutDayId
                    )
                }
                : undefined
    };


    const scheduled = resolveScheduledWorkout(
        date,
        program,
        context
    );


    return {
        date,
        timezone,
        program,
        context,
        ...scheduled
    };
}

export async function getNextScheduledWorkout(
    userId: string,
    now = new Date(),
    schedule?:Awaited<ReturnType<typeof getCurrentWorkoutSchedule>>
) {
    const current = schedule ?? await getCurrentWorkoutSchedule(
        userId,
        now
    );

    if (!current.program || current.program.schedule.paused) {
        return null;
    }

    const sessions = await WorkoutSession.find({
        userId,
        status: { $in: scheduledWorkoutStatuses },
        $and: [
            { $or: [
                { scheduledDate: current.date },
                { startMode: { $exists: false } }
            ] },
            { $or: [
                { localDate: current.date },
                {
                    startedAt: {
                        $gte: new Date(addLocalDays(current.date, -2)),
                        $lt: new Date(addLocalDays(current.date, 2))
                    }
                }
            ] }
        ]
    })
        .select("localDate startedAt timezone")
        .lean();

    const todayOccupied = sessions.some(session => {
        const date = isLocalDate(session.localDate)
            ? session.localDate
            : getLocalDate(session.timezone ?? current.timezone, session.startedAt);

        return date === current.date;
    });

    const currentWeek = getWeekBounds(current.date).start;

    // Look ahead up to 30 calendar days.
    for (
        let offset = todayOccupied ? 1 : 0;
        offset <= 30;
        offset++
    ) {
        const date = addLocalDays(current.date, offset);

        const sameWeek =
            getWeekBounds(date).start === currentWeek;

        const scheduled = resolveScheduledWorkout(
            date,
            current.program,
            {
                ...current.context,
                completedThisWeek: sameWeek
                    ? current.context.completedThisWeek
                    : 0
            }
        );

        if (
            scheduled.status === ScheduleStatus.WORKOUT &&
            scheduled.day
        ) {
            return {
                date,
                timezone: current.timezone,
                programId: current.program._id,
                programName: current.program.name,
                day: scheduled.day
            };
        }
    }

    return null;
}
