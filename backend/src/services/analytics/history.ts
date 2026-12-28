import WorkoutSession from "../../models/workoutSession.model.ts";
import { completed, working, normalizeSet, formulaVersion } from "../../utils/analytics.ts";
import { getActiveWorkout } from "../workoutSession.service.ts";
import { getWorkoutRestState } from "../../utils/workoutRestState.ts";
import { context, after, queryFor, type Input, type AnalyticsProfileSnapshot } from "./query.ts";
import type { IWorkoutSessionExercise } from "../../types/workoutSession.types.ts";

function detail(ex: IWorkoutSessionExercise, strict: boolean) {
    return {
        ...ex,
        metadataSource: ex.primaryMuscles ? "snapshot" : "unavailable",
        sets: ex.sets
            .filter((s) => !strict || working(s))
            .map((s) => ({
                ...s,
                normalized: completed(s) ? normalizeSet(ex, s) : null,
            })),
    };
}

export async function getExerciseHistory(userId: string, slug: string, input: Input = {}, profile?: AnalyticsProfileSnapshot) {
    const c = await context(userId, { ...input, exerciseSlug: slug }, "history", profile);
    const { order, limit } = c.page;
    const validSet = {
        completed: true,
        status: { $in: ["completed", null] },
        isWarmup: { $ne: true },
        setType: { $in: ["working", null] },
    };
    const filter = await queryFor(c);
    const stream = WorkoutSession.find({
        ...filter,
        exercises: {
            $elemMatch: { exerciseSlug: c.slug, ...(c.workingOnly && { sets: { $elemMatch: validSet } }) },
        },
        $and: [...(filter.$and ?? []), after("startedAt", c.page)],
    })
        .select("-corrections -userId -cardio")
        .sort({ startedAt: order, _id: order })
        .limit(limit + 1)
        .maxTimeMS(8000)
        .lean()
        .cursor({ batchSize: 4 });
    let more = false,
        bytes = 0;
    const rows = [];
    for await (const s of stream) {
        const row = {
            ...s,
            revision: s.__v ?? null,
            exercises: s.exercises
                .filter((e) => e.exerciseSlug === c.slug && (!c.workingOnly || e.sets.some(working)))
                .map((e) => detail(e, c.workingOnly)),
        };
        bytes += Buffer.byteLength(JSON.stringify(row));
        if (rows.length === limit || (rows.length && bytes > 4 * 1024 * 1024)) {
            more = true;
            break;
        }
        rows.push(row);
    }
    const last = rows.at(-1);
    return {
        formulaVersion,
        asOf: c.cutoff ?? null,
        timezone: c.timezone,
        displayUnits: c.units,
        normalizedUnits: { load: "kg", volume: "kg.reps", duration: "s", distance: "km" },
        nextCursor: more && last ? last.startedAt.getTime() + "." + last._id : null,
        sessions: rows,
    };
}

export async function getCurrentWorkoutContext(userId: string, exerciseId?: string) {
    const s = await getActiveWorkout(userId);
    if (!s) return null;
    if (exerciseId && !s.exercises.some((e) => String(e.exerciseId) === exerciseId))
        throw new Error("Exercise not found");
    return {
        sessionId: s._id,
        revision: s.__v,
        startedAt: s.startedAt,
        pausedAt: s.pausedAt,
        programId: s.workoutPlanId,
        planVersion: s.planVersion,
        planned: s.planSnapshot?.day ?? null,
        feedback: s.feedback,
        cardio: s.cardio,
        restTimer: getWorkoutRestState(s),
        currentExerciseId: exerciseId ?? null,
        exercises: s.exercises.map((e) => ({
            ...detail(e, false),
            plannedSlot: e.plannedSlotIndex == null ? null : s.planSnapshot?.day.exercises[e.plannedSlotIndex],
            completedSets: e.sets.filter(completed).map((set) => set.setId ?? set.setNumber),
            remainingPlannedSets: e.skipped
                ? []
                : e.sets
                      .filter(
                          (set) =>
                              !set.completed &&
                              set.plannedSetNumber != null &&
                              (!set.status || set.status === "pending"),
                      )
                      .map((set) => set.plannedSetNumber),
        })),
    };
}

export async function getExerciseContext(userId: string, slug: string, exerciseId?: string) {
    const [recent, current] = await Promise.all([
        getExerciseHistory(userId, slug, { workingOnly: "true", limit: "5" }),
        getCurrentWorkoutContext(userId, exerciseId),
    ]);
    return { recent, current };
}
