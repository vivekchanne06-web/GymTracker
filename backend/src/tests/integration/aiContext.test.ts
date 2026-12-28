import { expect, it } from "vitest";
import { Types } from "mongoose";
import "../setup.ts";
import Profile from "../../models/profile.model.ts";
import Exercise from "../../models/exercise.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import { getProfile } from "../../services/profile.service.ts";
import { getStrengthProfile, getStrengthProfileSummary } from "../../services/analytics/performance.ts";
import { getExerciseHistory } from "../../services/analytics/history.ts";
import { getRecentPerformedWorkoutFeedback, getWorkoutHistory } from "../../services/workoutHistory.service.ts";
import { buildUpcomingWorkoutContext } from "../../services/ai/context.builder.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { WorkoutScheduleMode } from "../../types/workoutPlan.types.ts";
import { WorkoutStartMode, WorkoutStatus } from "../../types/workoutSession.types.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import { getLocalDate, addLocalDays } from "../../utils/workoutDate.ts";

it("uses only owner history, including a lifetime PR older than the fixed recent window", async () => {
    const userId = new Types.ObjectId();
    const foreignOwner = new Types.ObjectId();
    const bench = exerciseSeed.find((e) => e.slug === "barbell-bench-press")!;
    await Exercise.create(bench);
    const now = new Date();
    const date = getLocalDate("UTC", now);
    const program = await WorkoutProgram.create({
        userId, name: "Synthetic Program", isDraft: false,
        days: [{
            name: "Synthetic Day", muscleGroups: bench.primaryMuscles,
            exercises: [{
                name: bench.name, sets: 3, options: [{ exerciseSlug: bench.slug, minReps: 8, maxReps: 12, restSeconds: 90, perSide: false }],
            }],
        }],
        schedule: { mode: WorkoutScheduleMode.ROTATION, paused: false, weekdays: [], advanceOnSkip: false },
    });
    await Profile.create({
        userId, activeWorkoutPlanId: program._id, fitnessGoals: [FitnessGoal.STRENGTH],
        preferences: { timezone: "UTC", restDays: [] },
    });

    async function record(owner: Types.ObjectId, ago: number, weight: number, status = WorkoutStatus.COMPLETED) {
        const localDate = addLocalDays(date, -ago);
        return WorkoutSession.create({
            userId: owner, localDate, day: 1, split: "Synthetic", status, startMode: WorkoutStartMode.UNSCHEDULED,
            startedAt: new Date(localDate + "T01:00:00Z"), completedAt: new Date(localDate + "T02:00:00Z"),
            notes: "private synthetic note",
            exercises: [{
                exerciseSlug: bench.slug, trackingType: bench.trackingType, equipment: bench.equipment,
                exerciseType: bench.exerciseType, exerciseId: new Types.ObjectId(), perSide: false,
                sets: [{ setId: new Types.ObjectId(), setNumber: 1, weight, reps: 8, loadUnit: "kg", completed: true }],
            }],
        });
    }

    const old = await record(userId, 365, 85);
    for (let days = 7; days <= 12; days++) await record(userId, days, 40);
    const foreign = await record(foreignOwner, 1, 999);
    await record(userId, 2, 888, WorkoutStatus.CANCELLED);

    // Compare optimized AI reads to the existing public analytics/history
    // paths on the very same DB records, including the old lifetime PR.
    const owner = String(userId);
    const snapshot = (await getProfile(owner))!;
    const full = await getStrengthProfile(owner, bench.slug);
    const summary = await getStrengthProfileSummary(owner, bench.slug, snapshot);
    expect(summary).toEqual({
        recordScope: full.recordScope, totalWorkouts: full.totalWorkouts,
        excludedSets: full.excludedSets, availability: full.availability, profiles: full.profiles,
    });
    const historyQuery = { workingOnly: "true", limit: "5", order: "desc" };
    expect(await getExerciseHistory(owner, bench.slug, historyQuery, snapshot))
        .toEqual(await getExerciseHistory(owner, bench.slug, historyQuery));
    expect((await getRecentPerformedWorkoutFeedback(owner, 5)).workouts)
        .toEqual((await getWorkoutHistory(owner, 1, 5, "performed", {}, true)).workouts);
    await expect(getStrengthProfileSummary(String(foreignOwner), bench.slug, snapshot)).rejects.toThrow("Invalid analytics query");
    const result = await buildUpcomingWorkoutContext(String(userId), now);
    const exercise = result.providerContext.exercises[0];
    expect(exercise.recent.sessions).toHaveLength(5);
    expect(exercise.recent.olderSessionsAvailable).toBe(true);
    expect(exercise.lifetime.totalWorkouts).toBe(7);
    expect(exercise.lifetime.groups[0].historicalSessions).toBe(7);
    const pr = exercise.lifetime.groups[0].records.find((entry) => entry.metric === "maxWeight")!;
    expect(pr.value).toBe(85);
    expect(result.localOnly.evidence[pr.source.evidence].sessionId).toBe(String(old._id));
    expect(Object.values(result.localOnly.evidence).some((ref) => ref.sessionId === String(foreign._id))).toBe(false);
    expect(JSON.stringify(result.providerContext)).not.toContain("private synthetic note");
    expect(JSON.stringify(result.providerContext)).not.toContain(String(userId));

    // A malicious or stale foreign program reference cannot select another owner's workout.
    await Profile.create({ userId: foreignOwner, activeWorkoutPlanId: program._id, preferences: { timezone: "UTC", restDays: [] } });
    await expect(buildUpcomingWorkoutContext(String(foreignOwner), now)).rejects.toMatchObject({ code: "NO_UPCOMING_WORKOUT" });
});
