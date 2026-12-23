import WorkoutSession from "../models/workoutSession.model.ts";
import WorkoutPlan from "../models/workoutPlan.model.ts";

import {
    WorkoutStatus,
    WorkoutSkipAction
} from "../types/workoutSession.types.ts";

import { WorkoutScheduleMode } from "../types/workoutPlan.types.ts";

import {
    getCurrentWorkoutSchedule,
    ScheduleStatus
} from "./workoutSchedule.service.ts";

import {
    getLocalDate,
    getLocalWeekday,
    addLocalDays,
    isLocalDate
} from "../utils/workoutDate.ts";


export enum CalendarStatus {
    READY = "Ready",
    IN_PROGRESS = "In Progress",
    COMPLETED = "Completed",
    SKIPPED = "Skipped",
    AUTO_SKIPPED = "Automatically Skipped",
    CANCELLED = "Cancelled",
    REST_DAY = "Rest Day"
}


type ScheduleState = Awaited<
    ReturnType<typeof getCurrentWorkoutSchedule>
>;


// Preserve original workout dates when available.
function sessionDate(
    session: {
        startedAt: Date;
        localDate?: string;
        timezone?: string;
    },
    timezone: string
) {
    if (isLocalDate(session.localDate)) {
        return session.localDate;
    }

    return getLocalDate(
        session.timezone ?? timezone,
        session.startedAt
    );
}


// Find sessions by stored local date or legacy timestamps.
function dateRange(
    userId: string,
    start: string,
    end: string
) {
    return {
        userId,
        $or: [
            {
                localDate: {
                    $gte: start,
                    $lte: end
                }
            },
            {
                startedAt: {
                    $gte: new Date(addLocalDays(start, -2)),
                    $lt: new Date(addLocalDays(end, 2))
                }
            }
        ]
    };
}


// Recorded workout statuses take precedence over schedules.
function classifyRecorded<
    T extends {
        status: WorkoutStatus;
        skipAction?: WorkoutSkipAction;
    }
>(
    sessions: T[],
    includeCancelled = false
) {
    const completed = sessions.find(
        session => session.status === WorkoutStatus.COMPLETED ||
            session.status === WorkoutStatus.PARTIAL
    );

    if (completed) {
        return {
            status: CalendarStatus.COMPLETED,
            session: completed
        };
    }

    const active = sessions.find(
        session => session.status === WorkoutStatus.IN_PROGRESS
    );

    if (active) {
        return {
            status: CalendarStatus.IN_PROGRESS,
            session: active
        };
    }

    const skipped = sessions.find(
        session => session.status === WorkoutStatus.SKIPPED
    );

    if (skipped) {
        return {
            status:
                skipped.skipAction === WorkoutSkipAction.REST
                    ? CalendarStatus.REST_DAY
                    : CalendarStatus.SKIPPED,

            session: skipped
        };
    }

    if (includeCancelled) {
        const cancelled = sessions.find(
            session => session.status === WorkoutStatus.CANCELLED
        );

        if (cancelled) {
            return {
                status: CalendarStatus.CANCELLED,
                session: cancelled
            };
        }
    }

    return null;
}


function currentCalendarStatus(
    current: ScheduleState
) {
    return (
        current.status === ScheduleStatus.WORKOUT ||
        current.status === ScheduleStatus.FREESTYLE
    )
        ? CalendarStatus.READY
        : CalendarStatus.REST_DAY;
}


// Retrieve today's workout attendance.
export async function getTodayWorkoutStatus(
    userId: string,
    now = new Date(),
    scheduleState?: ScheduleState
) {
    const current = scheduleState ??
        await getCurrentWorkoutSchedule(userId, now);

    const sessions = await WorkoutSession.find(
        dateRange(userId, current.date, current.date)
    )
        .sort({ startedAt: -1, _id: -1 })
        .lean();

    const daily = sessions.filter(
        session =>
            sessionDate(session, current.timezone) === current.date
    );

    const recorded = classifyRecorded(daily);
    const scheduled = classifyRecorded(daily.filter(
        session => session.scheduledDate !== undefined || session.startMode === undefined
    ));

    return {
        date: current.date,
        status: recorded?.status ?? currentCalendarStatus(current),
        session: recorded?.session ?? null,
        scheduledStatus: scheduled?.status ?? currentCalendarStatus(current),
        scheduledSession: scheduled?.session ?? null
    };
}


// Retrieve the recent attendance calendar.
export async function getWorkoutCalendar(
    userId: string, schedule?:ScheduleState
) {
    const current = schedule ?? await getCurrentWorkoutSchedule(userId);

    const today = current.date;
    const recent = addLocalDays(today, -29);

    const [first, sessions, legacyPlan] = await Promise.all([

        WorkoutSession.findOne({ userId })
            .sort({ startedAt: 1 })
            .select("startedAt localDate timezone")
            .lean(),

        WorkoutSession.find(
            dateRange(userId, recent, today)
        )
            .select(
                "startedAt localDate timezone status skipAction rescheduledTo workoutPlanId"
            )
            .lean(),

        current.program
            ? Promise.resolve(null)
            : WorkoutPlan.exists({
                userId,
                schemaVersion: { $ne: 2 },
                archived: { $ne: true }
            })
    ]);

    let start = first
        ? sessionDate(first, current.timezone)
        : today;

    const days = new Map<string, typeof sessions>();

    for (const session of sessions) {

        const date = sessionDate(
            session,
            current.timezone
        );

        if (date < recent || date > today) {
            continue;
        }

        if (date < start) {
            start = date;
        }

        if (!days.has(date)) {
            days.set(date, []);
        }

        days.get(date)!.push(session);
    }

    const calendar: {
        date: string;
        status: CalendarStatus;
    }[] = [];

    for (
        let date = start > recent ? start : recent;
        date <= today;
        date = addLocalDays(date, 1)
    ) {

        const recorded = classifyRecorded(
            days.get(date) ?? [],
            date !== today
        );

        if (recorded) {
            calendar.push({
                date,
                status: recorded.status
            });

            continue;
        }

        if (date === today) {
            calendar.push({
                date,
                status: currentCalendarStatus(current)
            });

            continue;
        }

        const weekday = getLocalWeekday(date);

        if (current.context.restDays.includes(weekday)) {
            calendar.push({
                date,
                status: CalendarStatus.REST_DAY
            });

            continue;
        }

        const program = current.program;

        // Do not infer missed workouts for paused schedules.
        if (program?.schedule.paused) {
            continue;
        }

        if (
            program?.schedule.mode === WorkoutScheduleMode.FIXED_WEEKLY
        ) {
            const assigned = program.schedule.weekdays.some(
                item => item.weekday === weekday
            );

            calendar.push({
                date,
                status: assigned
                    ? CalendarStatus.AUTO_SKIPPED
                    : CalendarStatus.REST_DAY
            });

            continue;
        }

        if (
            legacyPlan ||
            program?.schedule.mode === WorkoutScheduleMode.ROTATION
        ) {
            const deferred = sessions.some(session =>
                session.skipAction === WorkoutSkipAction.RESCHEDULE &&
                String(session.workoutPlanId) === String(program?._id) &&
                isLocalDate(session.rescheduledTo) &&
                sessionDate(session, current.timezone) < date &&
                date < session.rescheduledTo
            );

            calendar.push({
                date,
                status: deferred
                    ? CalendarStatus.REST_DAY
                    : CalendarStatus.AUTO_SKIPPED
            });
        }

        // Flexible weekly and freestyle gaps remain unrecorded.
    }

    return calendar;
}
