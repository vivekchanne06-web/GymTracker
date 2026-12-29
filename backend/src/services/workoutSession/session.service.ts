import { operation, workoutTime } from "../../utils/workoutOperation.ts";
import { createHash } from "node:crypto";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { captureRecommendationLink } from "../ai/recommendationOutcome.service.ts";

import { Error as MongooseError, isObjectIdOrHexString } from "mongoose";

import { nextPlan } from "../workoutPlan.service.ts";

import {
  WorkoutStatus,
  WorkoutSkipAction,
  WorkoutStartMode,
  type IWorkoutSession,
} from "../../types/workoutSession.types.ts";

import {
  CalendarStatus,
  getTodayWorkoutStatus,
} from "../workoutCalendar.service.ts";

import { assertWorkoutVersion, getOwnedSession, buildPlannedWorkout } from "./session.helpers.ts";
import { getWorkoutProgram } from "../workoutProgram.service.ts";
import { getPreferences } from "../profile.service.ts";
import type { IWorkoutDay, IWorkoutProgram } from "../../types/workoutPlan.types.ts";

import {
  getCurrentWorkoutSchedule,
  ScheduleStatus,
} from "../workoutSchedule.service.ts";

import {
  getLocalDate,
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

interface StartWorkoutOptions {
  preview?: boolean;
  mode?: WorkoutStartMode;
  programId?: string;
  workoutDayId?: string;
  requestKey?: string;
}

async function plannedWorkoutDetails(
  userId: string,
  program: IWorkoutProgram & { _id: NonNullable<IWorkoutSession["workoutPlanId"]> },
  day: IWorkoutDay,
) {
  return {
    workoutPlanId: program._id,
    workoutDayId: day._id,
    planVersion: program.version,
    planName: program.name,
    split: day.split ?? day.name,
    day: program.days.findIndex(item => String(item._id) === String(day._id)) + 1,
    ...await buildPlannedWorkout(userId, day),
  };
}

function isDuplicateKey(error: unknown) {
  return error instanceof Error && "code" in error && error.code === 11000;
}

async function replayStart(userId: string, key: string, signature: string) {
  const session = await WorkoutSession.findOne({ userId, startRequestKey: key })
    .select(operation.getStore() ? "+startRequestSignature +receipts" : "+startRequestSignature").lean();

  if (!session) return null;
  if (session.startRequestSignature !== signature) {
    throw new Error("Workout start request key was reused with different options");
  }

  const { startRequestSignature: _, ...data } = session;
  return data;
}

export async function startWorkout(userId: string, options?: Omit<StartWorkoutOptions,"preview">): Promise<NonNullable<Awaited<ReturnType<typeof getActiveWorkout>>>>;
export async function startWorkout(userId: string, options: StartWorkoutOptions & {preview:true}): Promise<Partial<IWorkoutSession>>;
export async function startWorkout(userId: string, options: StartWorkoutOptions = {}) {
  if (!isObjectIdOrHexString(userId)) throw new Error("Invalid user identity");

  const { mode, programId, workoutDayId, requestKey } = options;
  const op = operation.getStore();
  const signature = JSON.stringify(op ? [op.signature] : [mode, programId, workoutDayId]);

  if (requestKey) {
    const previous = await replayStart(userId, requestKey, signature);
    if (previous) return previous;
  }

  const active = await getActiveWorkout(userId);
  if (active) {
    if (options.preview) throw new Error("Complete or cancel your active workout first");
    if (!requestKey) return active;
    const previous = await replayStart(userId, requestKey, signature);
    if (previous) return previous;
    throw new Error("Complete or cancel your active workout first");
  }

  const now = workoutTime();
  let details: Partial<IWorkoutSession> = {
    planName: "Freestyle",
    split: "Freestyle",
    day: 1,
    exercises: [],
    startMode: mode ?? WorkoutStartMode.FREESTYLE,
  };

  let localDate: string;
  let timezone: string;

  if (mode === WorkoutStartMode.FREESTYLE || mode === WorkoutStartMode.UNSCHEDULED) {
    ({ timezone } = await getPreferences(userId));
    localDate = getLocalDate(timezone, now);
    details.advancesRotation = false;

    if (programId && workoutDayId) {
      const program = await getWorkoutProgram(userId, programId);
      const day = program.days.find(item => String(item._id) === workoutDayId);
      if (!day || program.isDraft || program.isArchived) {
        throw new Error("Workout plan not found");
      }
      details = { ...details, ...await plannedWorkoutDetails(userId, program, day) };
    }
  } else {
    const current = await getCurrentWorkoutSchedule(userId, now);
    ({ timezone, date: localDate } = current);
    const { scheduledStatus, scheduledSession } = await getTodayWorkoutStatus(userId, now, current);

    if (current.context.restDays.includes(getLocalWeekday(localDate))) {
      throw new Error("Today is your rest day");
    }
    if (scheduledStatus === CalendarStatus.COMPLETED) {
      throw new Error("Today's workout is already completed");
    }
    if (scheduledSession?.status === WorkoutStatus.SKIPPED) {
      throw new Error("Today's workout is already skipped");
    }
    if (current.program) {
      if (current.status !== ScheduleStatus.WORKOUT || !current.day) {
        throw new Error("No scheduled workout today");
      }
      details = {
        ...await plannedWorkoutDetails(userId, current.program, current.day),
        startMode: WorkoutStartMode.SCHEDULED,
      };
    } else {
      const legacy = await nextPlan(userId);
      if (legacy) {
        details = {
          workoutPlanId: legacy._id,
          planName: legacy.name,
          split: legacy.split,
          day: legacy.day,
          startMode: WorkoutStartMode.SCHEDULED,
          ...await buildPlannedWorkout(userId, {
            _id: legacy._id,
            name: legacy.name,
            split: legacy.split,
            muscleGroups: [],
            exercises: legacy.exercises,
            cardio: legacy.cardio,
          }),
        };
      } else if (mode === WorkoutStartMode.SCHEDULED) {
        throw new Error("No scheduled workout today");
      }
    }
    details.scheduledDate = localDate;
  }

  // A local optional link only; never change default exercises/sets or block
  // manual tracking if AI history/consent is unavailable.
  const plan = createHash("sha256").update(JSON.stringify([details.workoutPlanId, details.workoutDayId, details.planVersion,
    details.scheduledDate, timezone, details.planSnapshot])).digest("hex");
  if (options.preview) return { ...details, plan, timezone, localDate };
  if (op && mode === WorkoutStartMode.SCHEDULED && plan !== op.plan)
    throw new Error("Workout version conflict");
  const aiLink = await captureRecommendationLink(userId, details, now);
  try {
    const session = await WorkoutSession.create({
      ...details,
      ...(op ? { _id: op.workout } : {}),
      ...(aiLink ? { aiRecommendationLink: aiLink } : {}),
      userId,
      localDate,
      timezone,
      status: WorkoutStatus.IN_PROGRESS,
      cardio: [],
      startedAt: now,
      pausedDurationMs: 0,
      startRequestKey: requestKey,
      startRequestSignature: requestKey ? signature : undefined,
    });
    const { startRequestKey: _, startRequestSignature: __, ...data } = session.toObject();
    return data;
  } catch (error) {
    if (isDuplicateKey(error)) {
      if (requestKey) {
        const previous = await replayStart(userId, requestKey, signature);
        if (previous) return previous;
      } else {
        const active = await getActiveWorkout(userId);
        if (active) return active;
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

  const now = workoutTime();

  const current = await getCurrentWorkoutSchedule(userId, now);

  const { scheduledStatus, scheduledSession } = await getTodayWorkoutStatus(userId, now, current);
  const matchesSkip = (session: IWorkoutSession) =>
    (session.skipAction ?? WorkoutSkipAction.SKIP) === action &&
    session.rescheduledTo === rescheduledTo &&
    (reason === undefined || session.skipReason === reason.trim()) &&
    (advanceRotation === undefined || action !== WorkoutSkipAction.SKIP ||
      (session.advancesRotation ?? false) === advanceRotation);

  if (scheduledStatus === CalendarStatus.COMPLETED) {
    throw new Error("Today's workout is already completed");
  }

  // Handle repeated skip requests.
  if (scheduledSession?.status === WorkoutStatus.SKIPPED) {
    if (matchesSkip(scheduledSession)) return scheduledSession;
    throw new Error("Today's workout is already skipped");
  }

  if (scheduledStatus === CalendarStatus.REST_DAY) {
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

  // A local optional link only; never change default exercises/sets or block
  // manual tracking if AI history/consent is unavailable.
  const aiLink = await captureRecommendationLink(userId, details, now);
  try {
    const session = await WorkoutSession.create({
      ...details,
      ...(aiLink ? { aiRecommendationLink: aiLink } : {}),
      userId,
      localDate: current.date,
      scheduledDate: current.date,
      startMode: WorkoutStartMode.SCHEDULED,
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
  } catch (error) {
    if (isDuplicateKey(error)) {
      const previous = await WorkoutSession.findOne({
        userId, scheduledDate: current.date, status: WorkoutStatus.SKIPPED,
      }).lean();
      if (previous && matchesSkip(previous)) return previous;
    }
    throw error;
  }
};

type WorkoutDocument = Awaited<ReturnType<typeof getOwnedSession>>;

function endPause(session: WorkoutDocument, now: Date) {
  if (session.pausedAt) {
    session.pausedDurationMs = (session.pausedDurationMs ?? 0) +
      Math.max(0, now.getTime() - session.pausedAt.getTime());
    session.pausedAt = undefined;
  }
}

function assertActive(session: WorkoutDocument) {
  if (session.status !== WorkoutStatus.IN_PROGRESS) {
    throw new Error("Only active workouts can be modified");
  }
}

export async function setWorkoutPaused(
  userId: string, sessionId: string, paused: boolean, expectedVersion: number,
) {
  const session = await getOwnedSession(userId, sessionId);
  assertActive(session);

  const matches = (current: WorkoutDocument) =>
    current.status === WorkoutStatus.IN_PROGRESS &&
    Boolean(current.pausedAt) === paused &&
    current.pauseTransitionVersion === expectedVersion + 1;

  if (matches(session)) return session.toObject();
  assertWorkoutVersion(session, expectedVersion);
  if (Boolean(session.pausedAt) === paused) {
    throw new Error(paused ? "Workout is already paused" : "Workout is not paused");
  }

  const now = workoutTime();
  if (paused) {
    session.pausedAt = now;
  } else {
    endPause(session, now);
    session.resumedAt = now;
  }
  session.pauseTransitionVersion = expectedVersion + 1;
  return saveTransition(session, matches);
}

async function saveTransition(
  session: WorkoutDocument,
  matches: (current: WorkoutDocument) => boolean,
) {
  try {
    await session.save();
    return session.toObject();
  } catch (error) {
    if (error instanceof MongooseError.VersionError) {
      const current = await getOwnedSession(String(session.userId), String(session._id));
      if (matches(current)) return current.toObject();
    }
    throw error;
  }
}

export const cancelWorkout = async (userId: string, sessionId: string, expectedVersion?: number) => {
  const session = await getOwnedSession(userId, sessionId);
  const matches = (current: WorkoutDocument) => current.status === WorkoutStatus.CANCELLED;
  if (matches(session)) return session.toObject();
  assertActive(session);
  assertWorkoutVersion(session, expectedVersion);

  const now = workoutTime();
  endPause(session, now);
  session.status = WorkoutStatus.CANCELLED;
  session.cancelledAt = now;
  return saveTransition(session, matches);
};

export const finishWorkout = async (
  userId: string,
  sessionId: string,
  notes?: string,
  partial = false,
  expectedVersion?: number,
) => {
  const session = await getOwnedSession(userId, sessionId);
  const status = partial ? WorkoutStatus.PARTIAL : WorkoutStatus.COMPLETED;
  const trimmedNotes = notes?.trim();
  const matches = (current: WorkoutDocument) =>
    current.status === status && (trimmedNotes === undefined || current.notes === trimmedNotes);

  if (matches(session)) return session.toObject();
  assertActive(session);
  assertWorkoutVersion(session, expectedVersion);

  const hasCompletedSet = session.exercises.some(exercise =>
    exercise.sets.some(set => set.completed),
  );
  const hasLoggedCardio = session.cardio.some(cardio =>
    Number.isFinite(cardio.durationMinutes) && cardio.durationMinutes > 0,
  );
  if (!hasCompletedSet && !hasLoggedCardio) {
    throw new Error("Complete at least one workout set or cardio activity before finishing");
  }

  const now = workoutTime();
  endPause(session, now);
  session.status = status;
  session.completedAt = now;
  session.advancesRotation = !partial && Boolean(session.workoutPlanId) &&
    (session.startMode === WorkoutStartMode.SCHEDULED || session.startMode === undefined);

  if (trimmedNotes !== undefined) session.notes = trimmedNotes;
  return saveTransition(session, matches);
};
