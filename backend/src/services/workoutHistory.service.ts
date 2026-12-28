import WorkoutSession from "../models/workoutSession.model.ts";
import { WorkoutProgram } from "../models/workoutPlan.model.ts";
import { isObjectIdOrHexString, type QueryFilter } from "mongoose";

import { WorkoutStatus, type IWorkoutSession } from "../types/workoutSession.types.ts";
import { isLocalDate } from "../utils/workoutDate.ts";
import { getPreferences } from "./profile.service.ts";

const historyStatuses = [WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL, WorkoutStatus.SKIPPED, WorkoutStatus.CANCELLED];

interface WorkoutHistoryFilters {
  from?: unknown;
  to?: unknown;
  programId?: unknown;
  exerciseSlug?: unknown;
}

export async function historyFilter(
  userId: string, status: WorkoutStatus | "all" | "performed", { from, to, programId, exerciseSlug }: WorkoutHistoryFilters, zone?: string
) {
  const filter: QueryFilter<IWorkoutSession> = {
    userId, status: status === "all" ? { $in: historyStatuses } : status === "performed" ? { $in: [WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL] } : status
  };
  if (programId !== undefined) {
    if (typeof programId !== "string" || !isObjectIdOrHexString(programId)) {
      throw new Error("Invalid workout program filter");
    }
    const program = await WorkoutProgram.findOne({ userId, _id: programId, schemaVersion: 2 })
      .select("legacyDayIds").lean();
    filter.workoutPlanId = { $in: [programId, ...(program?.legacyDayIds ?? [])] };
  }
  if (exerciseSlug !== undefined) {
    if (typeof exerciseSlug !== "string" || !/^[a-z0-9-]{1,120}$/i.test(exerciseSlug)) {
      throw new Error("Invalid workout exercise filter");
    }
    filter["exercises.exerciseSlug"] = exerciseSlug.toLowerCase();
  }
  if (from !== undefined || to !== undefined) {
    if ((from !== undefined && !isLocalDate(from)) || (to !== undefined && !isLocalDate(to)) ||
        (typeof from === "string" && typeof to === "string" && from > to)) {
      throw new Error("Invalid workout date range");
    }
    const timezone = zone ?? (await getPreferences(userId)).timezone;
    const legacyDate = { $dateToString: {
      format: "%Y-%m-%d", date: "$startedAt", timezone: { $ifNull: ["$timezone", timezone] }
    } };
    filter.$or = [
      { localDate: { ...(from && { $gte: from }), ...(to && { $lte: to }) } },
      { localDate: null, $expr: { $and: [
        { $ne: ["$startedAt", null] },
        ...(from ? [{ $gte: [legacyDate, from] }] : []),
        ...(to ? [{ $lte: [legacyDate, to] }] : [])
      ] } }
    ];
  }
  return filter;
}

// Keep history ordering and projection identical for the paged API and the
// bounded internal AI feedback read, without an unused count query for AI.
function historyPage(filter: QueryFilter<IWorkoutSession>, skip: number, limit: number, includeSourceRevision: boolean) {
  return WorkoutSession.find(filter)
    .select(
      "planName split day status " +
      "workoutPlanId workoutDayId planVersion " +
      "localDate timezone startedAt completedAt cancelledAt startMode " +
      "notes feedback skipReason skipAction " +
      "advancesRotation rescheduledTo" + (includeSourceRevision ? " __v aiRecommendationLink" : ""),
    )
    .sort({ startedAt: -1, _id: -1 }).skip(skip).limit(limit).lean();
}

export async function getRecentPerformedWorkoutFeedback(userId: string, limit: number) {
  if (!isObjectIdOrHexString(userId) || !Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error("Invalid workout feedback request");
  const filter = await historyFilter(userId, "performed", {});
  return { workouts: await historyPage(filter, 0, limit, true) };
}

// Get paginated workout history
export const getWorkoutHistory = async (
  userId: string,
  page: number = 1,
  limit: number = 10,
  status: WorkoutStatus | "all" | "performed" = WorkoutStatus.COMPLETED,
  options: WorkoutHistoryFilters = {},
  includeSourceRevision = false, // internal AI evidence binding only; never a query option
) => {
  // Validate pagination
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error("Invalid page number");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error("Invalid page limit");
  }
  if ((page - 1) * limit > 100000) throw new Error("Invalid page number");

  // Validate workout status
  if (status !== "all" && status !== "performed" && !historyStatuses.includes(status)) {
    throw new Error("Invalid workout history status");
  }

  const filter = await historyFilter(userId, status, options);

  const skip = (page - 1) * limit;

  // Fetch workout history and total count concurrently
  const [workouts, total] = await Promise.all([
    historyPage(filter, skip, limit, includeSourceRevision),

    WorkoutSession.countDocuments(filter),
  ]);

  return {
    workouts,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
};

// Get complete details of an individual workout
export const getWorkoutById = async (userId: string, sessionId: string) => {
  const session = await WorkoutSession.findOne({
    _id: sessionId,
    userId,
  }).lean();

  if (!session) {
    throw new Error("Workout session not found");
  }

  return session;
};
