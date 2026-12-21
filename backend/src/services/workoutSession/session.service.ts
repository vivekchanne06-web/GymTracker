import WorkoutSession from "../../models/workoutSession.model.ts";

import { isObjectIdOrHexString } from "mongoose";

import { nextPlan } from "../workoutPlan.service.ts";

import {
  WorkoutStatus,
  WorkoutSkipAction,
  type IWorkoutSession,
} from "../../types/workoutSession.types.ts";

import {
  CalendarStatus,
  getTodayWorkoutStatus,
} from "../workoutCalendar.service.ts";

import { getEditableSession, buildPlannedWorkout } from "./session.helpers.ts";

import {
  getCurrentWorkoutSchedule,
  ScheduleStatus,
} from "../workoutSchedule.service.ts";

import {
  getLocalWeekday,
  addLocalDays,
  isLocalDate,
} from "../../utils/workoutDate.ts";

// Get an unfinished workout
export const getActiveWorkout = async (userId: string) => {
  if (!isObjectIdOrHexString(userId)) {
    throw new Error("Invalid user identity");
  }

  return WorkoutSession.findOne({
    userId,
    status: WorkoutStatus.IN_PROGRESS,
  })
    .sort({ startedAt: -1 })
    .lean();
};

// Start or resume a planned or freestyle workout
export const startWorkout = async (userId: string, freestyle = false) => {
  const activeWorkout = await getActiveWorkout(userId);

  if (activeWorkout) {
    return activeWorkout;
  }

  const now = new Date();
  const current = await getCurrentWorkoutSchedule(userId, now);
  const today = await getTodayWorkoutStatus(userId, now, current);

  if (current.context.restDays.includes(getLocalWeekday(current.date))) {
    throw new Error("Today is your rest day");
  }

  if (today.status === CalendarStatus.COMPLETED) {
    throw new Error("Today's workout is already completed");
  }

  if (
    today.status === CalendarStatus.SKIPPED ||
    today.session?.status === WorkoutStatus.SKIPPED
  ) {
    throw new Error("Today's workout is already skipped");
  }

  let details: Partial<IWorkoutSession> = {
    planName: "Freestyle",
    split: "Freestyle",
    day: 1,
    exercises: [],
  };

  if (!freestyle) {
    if (current.program) {
      if (current.status !== ScheduleStatus.WORKOUT || !current.day) {
        throw new Error("No scheduled workout today");
      }

      const planned = await buildPlannedWorkout(userId, current.day);

      const dayIndex = current.program.days.findIndex(
        (day) => String(day._id) === String(current.day!._id),
      );

      details = {
        workoutPlanId: current.program._id,
        workoutDayId: current.day._id,
        planVersion: current.program.version,
        planName: current.program.name,
        split: current.day.split ?? current.day.name,
        day: dayIndex + 1,
        ...planned,
      };
    } else {
      // Temporary fallback for legacy workout plans.
      const legacy = await nextPlan(userId);

      if (legacy) {
        const planned = await buildPlannedWorkout(userId, {
          _id: legacy._id,
          name: legacy.name,
          split: legacy.split,
          muscleGroups: [],
          exercises: legacy.exercises,
          cardio: legacy.cardio,
        });

        details = {
          workoutPlanId: legacy._id,
          planName: legacy.name,
          split: legacy.split,
          day: legacy.day,
          ...planned,
        };
      }
    }
  }

  try {
    const session = await WorkoutSession.create({
      ...details,
      userId,
      localDate: current.date,
      timezone: current.timezone,
      status: WorkoutStatus.IN_PROGRESS,
      cardio: [],
      startedAt: now,
    });

    return session.toObject();
  } catch (error) {
    // Handle concurrent workout starts.
    if (error instanceof Error && "code" in error && error.code === 11000) {
      const activeWorkout = await getActiveWorkout(userId);

      if (activeWorkout) {
        return activeWorkout;
      }
    }

    throw error;
  }
};

// Skip, rest or reschedule today's workout
export const skipTodayWorkout = async (
  userId: string,
  reason?: string,
  action = WorkoutSkipAction.SKIP,
  rescheduledTo?: string,
  advanceRotation?: boolean,
) => {
  if (!isObjectIdOrHexString(userId)) {
    throw new Error("Invalid user identity");
  }

  const now = new Date();

  const current = await getCurrentWorkoutSchedule(userId, now);

  const today = await getTodayWorkoutStatus(userId, now, current);

  if (today.status === CalendarStatus.COMPLETED) {
    throw new Error("Today's workout is already completed");
  }

  // Handle repeated skip requests.
  if (today.session?.status === WorkoutStatus.SKIPPED) {
    const previousAction = today.session.skipAction ?? WorkoutSkipAction.SKIP;

    if (
      previousAction === action &&
      today.session.rescheduledTo === rescheduledTo
    ) {
      return today.session;
    }

    throw new Error("Today's workout is already skipped");
  }

  if (today.status === CalendarStatus.REST_DAY) {
    throw new Error("Today is already a rest day");
  }

  const activeWorkout = await getActiveWorkout(userId);

  if (activeWorkout) {
    throw new Error("Complete or cancel your active workout first");
  }

  if (
    current.program &&
    current.status !== ScheduleStatus.WORKOUT &&
    action !== WorkoutSkipAction.REST
  ) {
    throw new Error("No scheduled workout today");
  }

  // Validate rescheduling.
  if (action === WorkoutSkipAction.RESCHEDULE) {
    if (
      !current.program ||
      !current.day ||
      !isLocalDate(rescheduledTo) ||
      rescheduledTo <= current.date ||
      rescheduledTo > addLocalDays(current.date, 30)
    ) {
      throw new Error("Invalid reschedule date");
    }

    if (current.context.restDays.includes(getLocalWeekday(rescheduledTo))) {
      throw new Error("Invalid reschedule date on rest day");
    }

    if (
      current.context.rescheduledWorkout &&
      current.context.rescheduledWorkout.date > current.date
    ) {
      throw new Error("Workout already rescheduled");
    }
  } else if (rescheduledTo !== undefined) {
    throw new Error("Invalid reschedule date");
  }

  let details: Partial<IWorkoutSession> = {
    planName: "Freestyle",
    split: "Freestyle",
    day: 1,
    advancesRotation: false,
  };

  // Program-based skip.
  if (current.program && current.day) {
    const { planSnapshot } = await buildPlannedWorkout(userId, current.day);

    const dayIndex = current.program.days.findIndex(
      (day) => String(day._id) === String(current.day!._id),
    );

    details = {
      workoutPlanId: current.program._id,
      workoutDayId: current.day._id,
      planVersion: current.program.version,
      planName: current.program.name,
      split: current.day.split ?? current.day.name,
      day: dayIndex + 1,
      planSnapshot,

      advancesRotation:
        action === WorkoutSkipAction.SKIP &&
        (advanceRotation ?? current.program.schedule.advanceOnSkip),
    };
  } else if (!current.program) {
    // Temporary legacy compatibility.
    const legacy = await nextPlan(userId);

    if (legacy) {
      details = {
        workoutPlanId: legacy._id,
        planName: legacy.name,
        split: legacy.split,
        day: legacy.day,

        advancesRotation:
          action === WorkoutSkipAction.SKIP && (advanceRotation ?? false),
      };
    }
  }

  const session = await WorkoutSession.create({
    ...details,
    userId,
    localDate: current.date,
    timezone: current.timezone,
    status: WorkoutStatus.SKIPPED,
    exercises: [],
    cardio: [],
    startedAt: now,
    skipReason: reason?.trim(),
    skipAction: action,
    rescheduledTo,
  });

  return session.toObject();
};

// Cancel an unfinished workout
export const cancelWorkout = async (userId: string, sessionId: string) => {
  const session = await getEditableSession(userId, sessionId);

  session.status = WorkoutStatus.CANCELLED;

  await session.save();

  return session.toObject();
};

// Complete an active workout
export const finishWorkout = async (
  userId: string,
  sessionId: string,
  notes?: string,
) => {
  const session = await getEditableSession(userId, sessionId);

  const hasCompletedSet = session.exercises.some((exercise) =>
    exercise.sets.some((set) => set.completed),
  );

  const hasLoggedCardio = session.cardio.some(
    (cardio) =>
      Number.isFinite(cardio.durationMinutes) && cardio.durationMinutes > 0,
  );

  if (!hasCompletedSet && !hasLoggedCardio) {
    throw new Error(
      "Complete at least one workout set or cardio activity before finishing",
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
