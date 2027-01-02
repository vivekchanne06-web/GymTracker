import { describe, it, expect } from "vitest";
import { Types } from "mongoose";

import {
    WorkoutScheduleMode,
    type IWorkoutDay,
    type IWorkoutSchedule
} from "../../types/workoutPlan.types.ts";

import {
    ScheduleStatus,
    getNextRotationDay,
    resolveScheduledWorkout
} from "../../services/workoutSchedule.service.ts";

import {
    getLocalDate,
    isLocalDate,
    addLocalDays,
    getWeekBounds
} from "../../utils/workoutDate.ts";

const days: IWorkoutDay[] = [
    {
        _id: new Types.ObjectId(),
        name: "Push",
        muscleGroups: [],
        exercises: []
    },
    {
        _id: new Types.ObjectId(),
        name: "Pull",
        muscleGroups: [],
        exercises: []
    },
    {
        _id: new Types.ObjectId(),
        name: "Legs",
        muscleGroups: [],
        exercises: []
    }
];

const createProgram = (
    overrides: Partial<IWorkoutSchedule> = {}
) => ({
    days,
    schedule: {
        mode: WorkoutScheduleMode.ROTATION,
        weekdays: [],
        advanceOnSkip: false,
        paused: false,
        ...overrides
    }
});

const context = {
    restDays: [],
    trainingDaysPerWeek: 3,
    completedThisWeek: 0
};

describe("Workout Scheduling", () => {

    it("starts rotation from the first day", () => {
        expect(getNextRotationDay(days)?.name)
            .toBe("Push");
    });

    it("advances to the next workout day", () => {
        expect(
            getNextRotationDay(days, String(days[0]!._id))?.name
        ).toBe("Pull");
    });

    it("restarts rotation after the final day", () => {
        expect(
            getNextRotationDay(days, String(days[2]!._id))?.name
        ).toBe("Push");
    });

    it("handles a removed workout day", () => {
        expect(
            getNextRotationDay(days, String(new Types.ObjectId()))?.name
        ).toBe("Push");
    });

    it("supports training on Sunday by default", () => {
        const result = resolveScheduledWorkout(
            "2026-12-20",
            createProgram(),
            context
        );

        expect(result.status).toBe(ScheduleStatus.WORKOUT);
    });

    it("respects configured rest days", () => {
        const result = resolveScheduledWorkout(
            "2026-12-20",
            createProgram(),
            { ...context, restDays: [0] }
        );

        expect(result.status).toBe(ScheduleStatus.REST);
    });

    it("resolves fixed weekly assignments", () => {
        const result = resolveScheduledWorkout(
            "2026-12-21",
            createProgram({
                mode: WorkoutScheduleMode.FIXED_WEEKLY,
                weekdays: [{
                    weekday: 1,
                    workoutDayId: days[1]!._id
                }]
            }),
            context
        );

        expect(result.status).toBe(ScheduleStatus.WORKOUT);
        expect(result.day?.name).toBe("Pull");
    });

    it("returns rest when no weekday workout is assigned", () => {
        const result = resolveScheduledWorkout(
            "2026-12-21",
            createProgram({
                mode: WorkoutScheduleMode.FIXED_WEEKLY
            }),
            context
        );

        expect(result.status).toBe(ScheduleStatus.REST);
    });

    it("respects flexible weekly training targets", () => {
        const result = resolveScheduledWorkout(
            "2026-12-21",
            createProgram({
                mode: WorkoutScheduleMode.FLEXIBLE_WEEKLY
            }),
            { ...context, completedThisWeek: 3 }
        );

        expect(result.status)
            .toBe(ScheduleStatus.WEEKLY_TARGET_REACHED);
    });

    it("supports paused schedules", () => {
        const result = resolveScheduledWorkout(
            "2026-12-21",
            createProgram({ paused: true }),
            context
        );

        expect(result.status).toBe(ScheduleStatus.PAUSED);
    });

    it("supports freestyle without an active program", () => {
        const result = resolveScheduledWorkout(
            "2026-12-21",
            null,
            context
        );

        expect(result.status).toBe(ScheduleStatus.FREESTYLE);
    });

    it("defers a rescheduled rotation workout", () => {
        const result = resolveScheduledWorkout(
            "2026-12-21",
            createProgram(),
            {
                ...context,
                rescheduledWorkout: {
                    date: "2026-12-23",
                    workoutDayId: String(days[1]!._id)
                }
            }
        );

        expect(result.status)
            .toBe(ScheduleStatus.RESCHEDULED);
    });

    it("selects the workout on its rescheduled date", () => {
        const result = resolveScheduledWorkout(
            "2026-12-23",
            createProgram(),
            {
                ...context,
                rescheduledWorkout: {
                    date: "2026-12-23",
                    workoutDayId: String(days[1]!._id)
                }
            }
        );

        expect(result.status).toBe(ScheduleStatus.WORKOUT);
        expect(result.day?.name).toBe("Pull");
    });
});

describe("Workout Date Utilities", () => {

    it("handles Indian midnight correctly", () => {
        expect(getLocalDate(
            "Asia/Kolkata",
            new Date("2026-12-20T18:29:59Z")
        )).toBe("2026-12-20");

        expect(getLocalDate(
            "Asia/Kolkata",
            new Date("2026-12-20T18:30:00Z")
        )).toBe("2026-12-21");
    });

    it("calculates Monday-based week boundaries", () => {
        expect(getWeekBounds("2026-12-20")).toEqual({
            start: "2026-12-14",
            endExclusive: "2026-12-21"
        });
    });

    it("handles calendar date rollover", () => {
        expect(addLocalDays("2026-12-31", 1))
            .toBe("2027-01-01");
    });

    it("rejects invalid calendar dates", () => {
        expect(isLocalDate("2026-02-30")).toBe(false);
        expect(isLocalDate("2026-12-21")).toBe(true);
    });
});