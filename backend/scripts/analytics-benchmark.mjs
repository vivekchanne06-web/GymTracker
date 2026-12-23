// Always use a disposable, dedicated server. Never read an application connection string.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import assert from "node:assert/strict";
import WorkoutSession from "../src/models/workoutSession.model.ts";
import { getExerciseHistory } from "../src/services/analytics/history.ts";
import { getStrengthProfile } from "../src/services/analytics/performance.ts";
import { getAnalytics } from "../src/services/analytics/report.ts";
import { addLocalDays } from "../src/utils/workoutDate.ts";

const server = await MongoMemoryServer.create();
const slug = "bench";
const runs = 3;
async function measure(fn) {
    const times = [];
    for (let i = 0; i < runs; i++) {
        const start = performance.now();
        const result = await fn();
        times.push(Math.round((performance.now() - start) * 10) / 10);
        assert.ok(result);
    }
    return times.sort((a, b) => a - b)[1];
}
try {
    await mongoose.connect(server.getUri("GymTracker_Analytics_Benchmark"));
    await WorkoutSession.init();
    const userId = new mongoose.Types.ObjectId();
    const owner = String(userId);
    let inserted = 0;
    for (const n of [0, 20, 250, 1000, 3000]) {
        const batch = [];
        for (; inserted < n; inserted++) {
            const localDate = addLocalDays("2026-01-01", -inserted);
            const startedAt = new Date(localDate + "T12:00:00Z");
            batch.push({
                userId,
                localDate,
                startedAt,
                completedAt: new Date(+startedAt + 3600000),
                pausedDurationMs: 0,
                day: 1,
                status: "Completed",
                startMode: "freestyle",
                split: "Synthetic",
                cardio: [],
                exercises: Array.from({ length: 5 }, (_, i) => ({
                    exerciseSlug: i === 0 && inserted % 3 === 0 ? slug : "exercise-" + i,
                    equipment: "Barbell",
                    trackingType: "Weight and Reps",
                    perSide: false,
                    primaryMuscles: ["Chest"],
                    secondaryMuscles: ["Triceps"],
                    sets: Array.from({ length: 3 }, (_, index) => ({
                        setNumber: index + 1,
                        completed: true,
                        weight: 40 + index,
                        reps: 8,
                    })),
                })),
            });
        }
        if (batch.length) await WorkoutSession.collection.insertMany(batch);
        const filter = {
            userId,
            status: { $in: ["Completed", "Partially Completed"] },
            "exercises.exerciseSlug": slug,
            exercises: { $elemMatch: { exerciseSlug: slug } },
        };
        const explain = await WorkoutSession.find(filter)
            .sort({ startedAt: -1, _id: -1 })
            .limit(21)
            .lean()
            .explain("executionStats");
        const { totalDocsExamined, totalKeysExamined } = explain.executionStats;
        const history = await measure(() => getExerciseHistory(owner, slug));
        const profile = await measure(async () => {
            const result = await getStrengthProfile(owner, slug);
            assert.equal(result.totalWorkouts, Math.ceil(n / 3));
            return result;
        });
        const workload = await measure(async () => {
            const result = await getAnalytics(owner, "workload", { from: "2025-01-02", to: "2026-01-01" });
            assert.equal(result.result.totalWorkouts, Math.min(365, n));
            return result;
        });
        console.log({
            n,
            history,
            profile,
            workload,
            totalDocsExamined,
            totalKeysExamined,
            heapMiB: Math.round(process.memoryUsage().heapUsed / 1048576),
        });
        if (n === 3000) {
            await WorkoutSession.collection.createIndex({
                userId: 1,
                "exercises.exerciseSlug": 1,
                startedAt: -1,
                _id: -1,
            });
            const plan = await WorkoutSession.find(filter)
                .sort({ startedAt: -1, _id: -1 })
                .limit(21)
                .lean()
                .explain("executionStats");
            console.log({
                candidateHistoryMs: await measure(() => getExerciseHistory(owner, slug)),
                examined: plan.executionStats.totalDocsExamined,
                keys: plan.executionStats.totalKeysExamined,
            });
        }
    }
} finally {
    await mongoose.disconnect();
    await server.stop();
}
