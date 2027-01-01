import { it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { WorkoutStatus, WorkoutStartMode } from "../../types/workoutSession.types.ts";
import { MuscleGroup } from "../../types/exercise.types.ts";
import { Types } from "mongoose";
import { client, signIn, userId } from "../fixtures/session.fixture.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import Exercise from "../../models/exercise.model.ts";
import CustomExercise from "../../models/customExercise.model.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { context } from "../../services/analytics/query.ts";
import { getExerciseContext } from "../../services/analytics/history.ts";
import { sufficiency } from "../../services/analytics/performance.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import { sections, trainingReport } from "../../services/analytics/report.ts";
import "../setup.ts";

const { default: app } = await import("../../app.ts");
const slug = "barbell-bench-press";
const path = "/api/v1/exercises/" + slug;
const window = { from: "2026-01-01", to: "2026-01-07" };
const bench = exerciseSeed.find((e) => e.slug === slug)!;
const base = {
    exerciseSlug: slug,
    trackingType: bench.trackingType,
    equipment: bench.equipment,
    exerciseType: bench.exerciseType,
    primaryMuscles: [MuscleGroup.CHEST],
    secondaryMuscles: [MuscleGroup.TRICEPS],
    perSide: false,
};
const set = { setNumber: 1, weight: 60, reps: 10, completed: true, rpe: 8, rir: 2, actualRestSeconds: 0 };
const cardio = {
    type: "Running",
    intensity: "Moderate",
    durationMinutes: 30,
    distance: 5,
    calories: 150,
    calorieSource: "user",
};
function workout(date: string, fields: Record<string, unknown> = {}) {
    const startedAt = new Date(date + "T08:00:00Z");
    return WorkoutSession.create({
        userId,
        localDate: date,
        startedAt,
        completedAt: new Date(+startedAt + 3600000),
        pausedDurationMs: 600000,
        status: WorkoutStatus.COMPLETED,
        day: 1,
        split: "Upper",
        startMode: WorkoutStartMode.SCHEDULED,
        scheduledDate: date,
        exercises: [
            { ...base, exerciseId: new Types.ObjectId(), sets: [{ ...set, setId: new Types.ObjectId() }] },
        ],
        ...fields,
    });
}
async function report(section: string, q = window) {
    return (
        await client(app)
            .get("/api/v1/analytics/" + section)
            .query(q)
            .expect(200)
    ).body.data.result;
}
beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-08T12:00:00Z"));
    await Exercise.insertMany([bench, { ...bench, name: "Alternate bench", slug: "another-bench" }]);
});
afterEach(() => vi.useRealTimers());

it("derives workload recency only from visible performed dates through today", async () => {
    await workout("2025-12-31");
    await workout("2026-01-06", { status: "Skipped", skipAction: "skip" });
    expect((await report("workload")).daysSinceTraining).toBeNull();
    await workout("2026-01-05", { status: "Partially Completed" });
    await workout("2026-01-09");
    const range = { ...window, to: "2026-01-10" };
    const full = await trainingReport(await context(String(userId), range));
    expect(await report("workload", range)).toEqual({ ...full.workouts, daysSinceTraining: 3 });
    expect(full.consistency.daysSinceTraining).toBe(3);
});

it("separates attendance, session totals, valid work, workload, observations and period comparisons", async () => {
    await workout("2025-12-28");
    await workout("2026-01-01", { feedback: { energy: 3, fatigue: 4, difficulty: 5 }, cardio: [cardio] });
    await workout("2026-01-01", {
        startMode: "unscheduled",
        scheduledDate: undefined,
        status: "Partially Completed",
        cardio: [{ ...cardio, distance: undefined, calorieSource: "equipment" }],
        exercises: [
            {
                ...base,
                sets: [
                    set,
                    ...["warm-up", "back-off", "drop", "failure"].map((setType, i) => ({
                        ...set,
                        setNumber: i + 2,
                        setType,
                    })),
                    { ...set, completed: false, status: "incomplete", setNumber: 6 },
                    { ...set, completed: false, status: "skipped", setNumber: 7 },
                ],
            },
        ],
    });
    await workout("2026-01-02", { status: "Cancelled" });
    await workout("2026-01-03", { status: "Skipped", skipAction: "reschedule", rescheduledTo: "2026-01-05" });
    await workout("2026-01-04", { status: "Skipped", skipAction: "rest" });
    await workout("2026-01-05", { status: "Partially Completed" });
    await workout("2026-01-06", { status: "Skipped", skipAction: "skip" });
    const fullReport = await trainingReport(await context(String(userId), window));
    expect(await report("workouts")).toEqual(fullReport.workouts);
    expect(await report("volume")).toEqual(fullReport.workouts);
    expect(await report("workload")).toEqual({ ...fullReport.workouts, daysSinceTraining: fullReport.consistency.daysSinceTraining });
    const stats = await report("workouts");
    expect(stats).toMatchObject({
        totalWorkouts: 3,
        completed: 1,
        partial: 2,
        trainingDays: 2,
        workingSets: 3,
        volumeKgReps: 3600,
        workingVolumeKgReps: 1800,
        totalReps: 60,
        elapsedSeconds: 10800,
        unpausedSeconds: 9000,
        averageRestSeconds: 0,
        feedback: { energy: 3, fatigue: 4, difficulty: 5 },
        comparison: { volume: { absolute: 3000, percent: 500 } },
    });
    expect(stats.daily).toHaveLength(2);
    expect(stats.weekly).toHaveLength(2);
    expect(stats.monthly).toHaveLength(1);
    const attendance = await report("consistency");
    expect(attendance).toMatchObject({
        trainingDays: 2,
        scheduled: 3,
        completedScheduled: 1,
        partialScheduled: 1,
        adherencePercent: null,
    });
    expect(attendance.calendar[0].unscheduled).toBe(1);
    expect(attendance.interruptions[0].daysWithoutRecordedTraining).toBe(3);
    const muscles = await report("muscle-groups");
    expect(muscles.groups).toMatchObject([
        { name: "Chest", primary: 3, trainingDays: 2 },
        { name: "Triceps", secondary: 3 },
    ]);
    const activity = await report("cardio");
    expect(activity.modalities[0]).toMatchObject({
        distanceKm: 5,
        seconds: 3600,
        averageSpeedKmh: 10,
        paceSecondsPerKm: 360,
        calories: { user: 150, equipment: 150 },
    });
    expect((await report("personal-records")).exercises[0].records.maxWeight.value).toBe(60);
    const api = client(app);
    await api
        .patch("/api/profile")
        .send({ fitnessGoals: Object.values(FitnessGoal), previousStrength: "unverified note" })
        .expect(200);
    expect(await report("goals")).toHaveLength(6);
    const dashboard = (await api.get("/api/dashboard").query(window).expect(200)).body.data;
    expect(dashboard.recentWorkouts).toHaveLength(4);
    expect(dashboard.analytics.workouts.totalWorkouts).toBe(3);
});

it("pages equal timestamps both ways, filters actual exercises and respects revision cutoffs", async () => {
    const api = client(app);
    const a = await workout("2026-01-01", { notes: "first" });
    const b = await workout("2026-01-01", {
        startMode: "freestyle",
        scheduledDate: undefined,
        exercises: [
            {
                ...base,
                replacedExerciseSlug: "another-bench",
                sets: [
                    { ...set, weight: 90, setType: "warm-up" },
                    { ...set, setNumber: 2, weight: 50 },
                ],
            },
        ],
    });
    for (const order of ["asc", "desc"]) {
        const first = (
            await api
                .get(path + "/history")
                .query({ limit: 1, order, workingOnly: true })
                .expect(200)
        ).body.data;
        const second = (
            await api
                .get(path + "/history")
                .query({ limit: 1, order, cursor: first.nextCursor })
                .expect(200)
        ).body.data;
        expect(first.sessions[0].sets).toBeUndefined();
        expect(first.sessions[0].exercises[0].sets).toHaveLength(1);
        expect([first.sessions[0]._id, second.sessions[0]._id]).toEqual(
            (order === "asc" ? [a, b] : [b, a]).map((s) => String(s._id)),
        );
        expect(second.nextCursor).toBeNull();
    }
    expect((await api.get("/api/exercises/another-bench/history").expect(200)).body.data.sessions).toHaveLength(
        0,
    );
    const asOf = new Date().toISOString();
    const profile = async () => (await api.get(path + "/strength-profile").expect(200)).body.data;
    const original = await profile();
    expect(original.profiles[0]).toMatchObject({
        historicalSessions: 2,
        records: { maxWeight: { value: 60 }, estimated1RMKg: { value: 80 } },
    });
    vi.setSystemTime(new Date("2026-01-09T00:00:00Z"));
    const correction = "/api/workout-history/" + a._id + "/correction";
    const patch = { exercise: 0, set: 1, fields: { weight: 20 }, version: 0 };
    await api.patch(correction).send(patch).expect(200);
    await api.patch(correction).send(patch).expect(409);
    expect((await profile()).personalRecords.maxWeight).toBe(50);
    const replay = await api
        .get(path + "/history")
        .query({ asOf })
        .expect(200);
    expect(replay.body.data.sessions.map((s: { _id: string }) => s._id)).toEqual([String(b._id)]);
    expect(
        (
            await api
                .get(path + "/strength-profile")
                .query({ asOf })
                .expect(200)
        ).body.data.totalWorkouts,
    ).toBe(1);
    expect((await api.get(path + "/history?limit=50").expect(200)).text).not.toMatch(
        /startRequest|setRequests|corrections/,
    );
});

it("recalculates corrected cardio, duration and compatible substitutions without moving attendance", async () => {
    const api = client(app);
    const original = await workout("2026-01-02", { cardio: [cardio] });
    const url = "/api/workout-history/" + original._id;
    const patch = (version: number, fields: object, exercise?: number) =>
        api.patch(url + "/correction").send({ version, fields, exercise });
    await patch(0, { durationSeconds: 3601 }).expect(400);
    await patch(0, { cardio: { index: 4, distance: 10 } }).expect(404);
    await patch(0, { cardio: { index: 0, distance: -2 } }).expect(400);
    await patch(0, { cardio: { index: 0, owner: "x" } }).expect(400);
    await patch(0, { exerciseSlug: "unknown" }, 0).expect(404);
    await patch(0, { durationSeconds: 1200 }).expect(200);
    await patch(1, { cardio: { index: 0, distance: 6 } }).expect(200);
    const result = (await patch(2, { exerciseSlug: "another-bench" }, 0).expect(200)).body.data;
    expect(result.localDate).toBe("2026-01-02");
    expect(result.corrections[2].previous.exercise.exerciseSlug).toBe(slug);
    expect((await api.get(url + "/summary").expect(200)).body.data.time).toMatchObject({
        unpausedSeconds: 1200,
        elapsedSeconds: 3600,
    });
    expect((await report("cardio")).modalities[0].paceSecondsPerKm).toBe(300);
    expect((await api.get(path + "/progress").expect(200)).body.data.totalWorkouts).toBe(0);
});

it("keeps machines separate, permits archived owner history, and denies cross-account reads", async () => {
    const api = client(app),
        other = client(app, await signIn());
    const custom = "custom-" + new Types.ObjectId();
    await CustomExercise.create({ ...bench, slug: custom, userId, normalizedName: "mine", isArchived: true });
    for (const [i, equipmentContextId] of [undefined, "M1", "M2"].entries()) {
        await workout("2026-01-0" + (i + 1), {
            exercises: [
                { ...base, exerciseSlug: custom, equipment: "Machine", equipmentContextId, sets: [set] },
            ],
        });
    }
    const url = "/api/exercises/" + custom;
    const result = (await api.get(url + "/strength-profile").expect(200)).body.data;
    expect(result.profiles).toHaveLength(2);
    expect(result.excludedSets).toBe(1);
    for (const suffix of ["/history", "/strength-profile", "/progress"])
        await other.get(url + suffix).expect(404);
    await other.get("/api/analytics/personal-records").query({ exerciseSlug: custom }).expect(404);
    await other
        .get("/api/analytics/volume")
        .query({ userId: String(userId) })
        .expect(400);
    expect(
        (await other.get("/api/analytics/workload").query(window).expect(200)).body.data.result.totalWorkouts,
    ).toBe(0);
    for (const section of sections)
        await request(app)
            .get("/api/v1/analytics/" + section)
            .expect(401);
    for (const q of [
        { limit: 51 },
        { order: "invalid" },
        { workingOnly: "x" },
        { asOf: "bad" },
        { cursor: "no" },
        { from: "bad" },
    ])
        await api
            .get(path + "/history")
            .query(q)
            .expect(400);
    await api
        .get(path + "/history")
        .query({ programId: String(userId) })
        .expect(404);
    await api.get("/api/analytics/volume?limit=10").expect(400);
});

it("combines bounded older working sets with current performance and validated equipment context", async () => {
    const api = client(app);
    await workout("2025-06-01");
    expect((await api.get(path + "/strength-profile").expect(200)).body.data.profiles[0].sufficiency).toBe(
        "STALE_HISTORY",
    );
    const root = "/api/workouts";
    expect((await api.get(root + "/active/context").expect(200)).body.data).toBeNull();
    const s = (
        await api
            .post(root + "/start")
            .send({ mode: "freestyle" })
            .expect(200)
    ).body.data;
    const extra = root + "/" + s._id + "/exercises";
    const added = (await api.post(extra).send({ exerciseSlug: slug }).expect(200)).body.data;
    const ref = added.exercises[0].exerciseId;
    const entry = extra + "/" + ref;
    await api
        .patch(entry + "/equipment")
        .send({ equipmentContextId: "bad space", version: added.__v })
        .expect(400);
    await api
        .patch(entry + "/equipment")
        .send({ equipmentContextId: "rack-1", version: added.__v })
        .expect(200);
    await api
        .patch(entry + "/sets/1")
        .send({ reps: 7, weight: 40, completed: true })
        .expect(200);
    const current = await getExerciseContext(String(userId), slug, ref);
    expect(current.current?.exercises[0]).toMatchObject({
        equipmentContextId: "rack-1",
        metadataSource: "snapshot",
    });
    expect(current.current?.exercises[0].completedSets).toHaveLength(1);
    expect(current.recent.sessions).toHaveLength(1);
    await api.get(root + "/active/context?exerciseId=bad").expect(400);
    await api.get(root + "/active/context?exerciseId=" + userId).expect(404);
    expect([0, 1, 3, 6].map((n) => sufficiency(n, 2))).toEqual([
        "NO_DATA",
        "LIMITED_DATA",
        "SUFFICIENT_INITIAL_DATA",
        "ESTABLISHED_HISTORY",
    ]);
});

it("uses historical muscle snapshots and reports catalog fallback independently", async () => {
    await workout("2026-01-02", { exercises: [{ ...base, primaryMuscles: undefined, sets: [set] }] });
    await workout("2026-01-03", {
        exercises: [{ ...base, primaryMuscles: undefined, exerciseSlug: "removed", sets: [set] }],
    });
    await workout("2026-01-04");
    await Exercise.updateOne({ slug }, { $set: { primaryMuscles: ["Back"], isActive: false } });
    const result = await report("muscle-groups");
    expect(result.metadataSources).toEqual({ catalogFallback: 1, snapshot: 1, unavailable: 1 });
    expect(result.groups).toEqual(
        expect.arrayContaining([
            expect.objectContaining({ name: "Chest", primary: 1 }),
            expect.objectContaining({ name: "Back", primary: 1 }),
        ]),
    );
});

it("exports private fitness records by owner without credentials or retry receipts and deletes them", async () => {
    const api = client(app),
        other = client(app, await signIn());
    const url = "/api/account/export/";
    await api
        .patch("/api/preferences")
        .send({ restDays: [1] })
        .expect(200);
    await workout("2026-01-01", {
        startRequestKey: "private-retry-key",
        startRequestSignature: "test-signature",
    });
    const own = await api.get(url + "workouts").expect(200);
    expect(own.body.data.entries).toHaveLength(1);
    expect(own.text).not.toMatch(/private-retry-key|startRequestSignature|setRequests/);
    expect((await other.get(url + "workouts").expect(200)).body.data.entries).toEqual([]);
    expect((await api.get(url + "profile").expect(200)).text).toContain("scheduleHistory");
    for (const section of ["exercises", "measurements", "programs"]) await api.get(url + section).expect(200);
    await api.get(url + "authsessions").expect(400);
    await api.get(url + "workouts?cursor=x").expect(400);
    await api.delete("/api/account").send({ confirmation: "DELETE" }).expect(200);
    await api.get(url + "profile").expect(401);
    expect(await WorkoutSession.countDocuments({ userId })).toBe(0);
});

it("keeps lifetime records independent of range and separates hold, assistance, speed and distance records", async () => {
    const row = (trackingType: string, values: object) => ({
        ...base,
        equipment: "Bodyweight",
        trackingType,
        sets: [{ completed: true, setNumber: 1, ...values }],
    });
    await workout("2025-01-01", {
        exercises: [
            row("Reps", { reps: 6, assistanceWeight: 12, loadBasis: "assistance" }),
            row("Duration", { durationSeconds: 75 }),
            row("Duration and Distance", { durationSeconds: 300, distance: 1 }),
            row("Reps", { reps: 6, assistanceWeight: 10, loadBasis: "assistance" }),
        ],
    });
    await workout("2026-01-03", {
        exercises: [
            { ...base, sets: [set] },
            { ...base, sets: [set] },
        ],
    });
    const api = client(app);
    const all = (await api.get("/api/analytics/personal-records").expect(200)).body.data.result;
    expect(all.scope).toBe("lifetime");
    expect(all.exercises).toHaveLength(4);
    expect(all.exercises[0].records["minAssistanceKgAtReps:6"].value).toBe(10);
    expect(all.exercises[1].records.maxDurationSeconds.value).toBe(75);
    expect(all.exercises[2].records.paceSecondsPerKm.value).toBe(300);
    expect(all.exercises[3].records.maxVolume.value).toBe(1200);
    expect(all.cardio[0].longest.seconds).toBe(300);
    const period = await report("personal-records");
    expect(period.exercises).toHaveLength(1);
    expect(period.scope).toBe("selected-period");
});

it("renders empty summaries without fabricated totals and enforces filtering limits", async () => {
    const summary = await report("workouts");
    expect(summary).toMatchObject({
        totalWorkouts: 0,
        trainingDays: 0,
        volumeKgReps: null,
        averageRpe: null,
        unpausedSeconds: null,
    });
    const api = client(app);
    await api.get("/api/analytics/goals?from=2022-01-01&to=2026-01-01").expect(400);
    await api.get("/api/analytics/cardio?workingOnly=false").expect(400);
    await api.get("/api/analytics/workload?programId=invalid").expect(400);
    await api.get("/api/analytics/consistency?exerciseSlug=../").expect(400);
    await api.get("/api/body-measurements?exerciseSlug=bench").expect(400);
    await api.get("/api/body-analytics/progress?exerciseSlug=bench").expect(400);
    await api.get("/api/dashboard?asOf=2026-01-05T00:00:00Z").expect(400);
});
