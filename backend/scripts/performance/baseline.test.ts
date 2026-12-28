import { it, expect, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import app from "../../src/app.ts";
import User from "../../src/models/user.model.ts";
import Profile from "../../src/models/profile.model.ts";
import Exercise from "../../src/models/exercise.model.ts";
import WorkoutSession from "../../src/models/workoutSession.model.ts";
import AIRecommendationHistory from "../../src/models/aiRecommendation.model.ts";
import { WorkoutProgram } from "../../src/models/workoutPlan.model.ts";
import { exerciseSeed } from "../../src/seeds/exercise.seed.ts";
import { WorkoutScheduleMode } from "../../src/types/workoutPlan.types.ts";
import { WorkoutStatus, WorkoutStartMode } from "../../src/types/workoutSession.types.ts";
import { getLocalDate, addLocalDays } from "../../src/utils/workoutDate.ts";
import { createAuthSession } from "../../src/services/authSession.service.ts";
import { SESSION_CONFIG } from "../../src/config/session.ts";
import { AI_CONSENT_VERSION } from "../../src/services/ai/consent.policy.ts";
import { grantAIConsent } from "../../src/services/ai/consent.service.ts";
import { AI_CHECK_IN_VERSION } from "../../src/services/ai/safety.policy.ts";
import { getAICheckInForm } from "../../src/services/ai/safety.service.ts";
import { buildUpcomingWorkoutContext } from "../../src/services/ai/context.builder.ts";
import { getAnalytics } from "../../src/services/analytics/report.ts";
import { createGroqProvider } from "../../src/services/ai/groq.provider.ts";
import { AIProviderError, GROQ_MODEL, type StructuredAIRequest } from "../../src/services/ai/provider.ts";
import { buildBudgetedGroqRequest } from "../../src/services/ai/tokenBudget.ts";
import { syntheticNoTarget, syntheticResult } from "../../src/tests/fixtures/aiRecommendation.fixture.ts";

vi.mock("../../src/services/ai/groq.provider.ts", () => ({ createGroqProvider: vi.fn() }));

const round = (n: number) => Math.round(n * 10) / 10;
function stats(times: number[]) {
    const sorted = [...times].sort((a, b) => a - b);
    const pct = (p: number) => sorted.length ? round(sorted[Math.ceil(p * sorted.length) - 1]) : null;
    return { n: sorted.length, p50Ms: pct(.5), p95Ms: sorted.length >= 20 ? pct(.95) : null,
        p99Ms: sorted.length >= 100 ? pct(.99) : null, maxMs: pct(1) };
}
function report(event: string, data: object) {
    console.log("PERF " + JSON.stringify({ event, ...data }));
}
const sizes = [0, 20, 250, 1000];
const slugs = ["barbell-bench-press", "dumbbell-bench-press", "chest-press-machine", "decline-bench-press"];
const exercises = slugs.map(slug => exerciseSeed.find(e => e.slug === slug)!);

it("measures isolated authenticated workloads and mocked AI, never an external database or provider", async () => {
    expect(mongoose.connection.readyState).toBe(0);
    const db = await MongoMemoryServer.create();
    let server: http.Server | undefined;
    try {
        await mongoose.connect(db.getUri("GymTracker_Performance_Synthetic"), { monitorCommands: true });
        expect(mongoose.connection.name).toBe("GymTracker_Performance_Synthetic");
        await Promise.all(Object.values(mongoose.models).map(m => m.init()));
        // Phase 06's existing optional development index; starting from the deployed schema,
        // not the pre-index Phase 06 fixture. No changes outside the disposable server.
        await WorkoutSession.collection.createIndex({ userId: 1, "exercises.exerciseSlug": 1, startedAt: -1, _id: -1 },
            { name: "user_exercise_history" });
        await Exercise.insertMany(exercises);
        const now = new Date(), today = getLocalDate("UTC", now);
        const users = [];
        for (let i = 0; i < 100; i++) {
            const owner = new Types.ObjectId();
            const n = sizes[i % sizes.length];
            const user = await User.create({ _id: owner, googleId: String(owner), email: owner + "@example.org", name: "Synthetic", emailVerifiedAt: now });
            const program = await WorkoutProgram.create({
                userId: owner, name: "Synthetic", isDraft: false, days: [{
                    name: "Synthetic training", muscleGroups: exercises[0].primaryMuscles,
                    exercises: exercises.map(e => ({ name: e.name, sets: 3, options: [{
                        exerciseSlug: e.slug, minReps: 8, maxReps: 12, restSeconds: 90, perSide: false,
                    }] })),
                }],
                schedule: { mode: WorkoutScheduleMode.ROTATION, paused: false, weekdays: [], advanceOnSkip: false },
            });
            await Profile.create({ userId: owner, activeWorkoutPlanId: program._id, preferences: { timezone: "UTC", restDays: [] } });
            const session = await createAuthSession(user._id);
            const rows = Array.from({ length: n }, (_, j) => {
                const date = addLocalDays(today, -j - 7), startedAt = new Date(date + "T01:00:00Z");
                return { userId: owner, localDate: date, startedAt, createdAt: startedAt, updatedAt: startedAt,
                    completedAt: new Date(+startedAt + 3600000), __v: 0, day: 1, split: "Synthetic",
                    status: WorkoutStatus.COMPLETED, startMode: WorkoutStartMode.UNSCHEDULED, pausedDurationMs: 0,
                    cardio: [], exercises: exercises.filter((_e, k) => (j + k) % 3 !== 0).map(e => ({
                        exerciseSlug: e.slug, exerciseId: new Types.ObjectId(), trackingType: e.trackingType,
                        equipment: e.equipment, exerciseType: e.exerciseType, primaryMuscles: e.primaryMuscles,
                        secondaryMuscles: e.secondaryMuscles, perSide: false,
                        sets: Array.from({ length: 3 }, (_, k) => ({
                            setId: new Types.ObjectId(), setNumber: k + 1, completed: true,
                            weight: j === n - 1 ? 80 : 40 + k, reps: 8, loadUnit: "kg",
                        })),
                    })),
                };
            });
            if (rows.length) await WorkoutSession.collection.insertMany(rows);
            const history = await AIRecommendationHistory.collection.insertOne({
                userId: owner, programId: program._id, dayId: program.days[0]._id,
                scheduledDate: addLocalDays(today, -2), currentVersion: 1, attemptNumber: 1,
                attempt: { id: randomUUID(), state: "succeeded", startedAt: now, expiresAt: now },
                revisions: [{ ...syntheticResult(), version: 1, attemptNumber: 1, generatedAt: now,
                    planVersion: program.version, contextVersion: "synthetic-storage-fixture", contextFingerprint: "synthetic",
                    consent: { revision: 1, disclosureVersion: AI_CONSENT_VERSION },
                    bindings: { exercises: { exercise1: slugs[0] }, evidence: {}, equipment: {}, bands: {} },
                }],
                createdAt: now, updatedAt: now,
            });
            users.push({ owner: String(owner), n, programId: String(program._id), dayId: String(program.days[0]._id),
                historyId: String(history.insertedId), ip: "127.0.0." + (i + 2), cookie: SESSION_CONFIG.cookieName + "=" + session.token });
        }
        report("fixture", { users: users.length, historySizes: sizes, totalHistory: users.reduce((s,u) => s + u.n, 0), exercisesPerPlan: exercises.length,
            mongoVersion: (await mongoose.connection.db!.admin().serverInfo()).version, node: process.version });
        const dbTimes: number[] = [];
        const counts: Record<string, number> = {};
        mongoose.connection.getClient().on("commandSucceeded", e => {
            if (["find", "aggregate", "getMore", "update", "insert", "delete", "findAndModify"].includes(e.commandName)) {
                dbTimes.push(e.duration);
                counts[e.commandName] = (counts[e.commandName] ?? 0) + 1;
            }
        });
        function resetDB() { dbTimes.length = 0; for (const name of Object.keys(counts)) delete counts[name]; }
        const reference = process.env.GT_COMPARE_PHASE07 === "1"
            ? await import("../../src/services/ai/" + "phase07-baseline.generated.ts") as typeof import("../../src/services/ai/context.builder.ts")
            : undefined;
        // Serial context preparation and explain: warm once, then three measured samples per size.
        for (const n of sizes) {
            const u = users.find(x => x.n === n)!;
            await buildUpcomingWorkoutContext(u.owner);
            resetDB();
            const times = [];
            let bytes = 0, contextDigest = "";
            for (let j = 0; j < 3; j++) {
                const t = performance.now();
                const ctx = await buildUpcomingWorkoutContext(u.owner);
                times.push(performance.now() - t);
                bytes = ctx.localOnly.bytes;
                // Check shape/metrics without logging data or unstable ObjectIds.
                contextDigest = JSON.stringify(ctx.providerContext.exercises.map(e => [e.recent.sessions.length, e.lifetime.totalWorkouts]));
            }
            report("context", { history: n, ...stats(times), dbCalls: { ...counts }, db: stats(dbTimes), bytes, contextDigest });
        }
        const largest = users.find(x => x.n === 1000)!;
        const filter = { userId: new Types.ObjectId(largest.owner), status: { $in: [WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL] },
            "exercises.exerciseSlug": slugs[0], exercises: { $elemMatch: { exerciseSlug: slugs[0] } } };
        const plan = await WorkoutSession.find(filter).sort({ startedAt: -1, _id: -1 }).limit(21).lean().explain("executionStats");
        report("explain", { returned: plan.executionStats.nReturned, keys: plan.executionStats.totalKeysExamined,
            docs: plan.executionStats.totalDocsExamined, millis: plan.executionStats.executionTimeMillis });
        server = app.listen(0, "127.0.0.1");
        await once(server, "listening");
        let port = (server.address() as { port: number }).port;
        type UserFixture = typeof users[number];
        type Response = { status: number; data: any; code?: string; ms: number };
        const request = (u: UserFixture, method: string, path: string, body?: object): Promise<Response> => new Promise((resolve, reject) => {
            const start = performance.now();
            const payload = body === undefined ? undefined : JSON.stringify(body);
            // One independent loopback address per simulated user on Linux, rather than
            // faking trust-proxy headers or disabling real per-IP application limits.
            const req = http.request({ hostname: "127.0.0.1", port, localAddress: u.ip, method, path: "/api/v1" + path,
                agent: false, headers: { cookie: u.cookie, origin: "http://localhost:5173",
                    ...(payload && { "content-type": "application/json", "content-length": Buffer.byteLength(payload) }) } }, res => {
                let raw = "";
                res.setEncoding("utf8"); res.on("data", c => { raw += c; });
                res.on("end", () => { try {
                    const json = JSON.parse(raw);
                    resolve({ status: res.statusCode!, data: json.data, code: json.code, ms: performance.now() - start });
                } catch (e) { reject(e); } });
                res.on("error", reject);
            });
            req.setTimeout(45000, () => req.destroy(new Error("Synthetic request timed out")));
            req.on("error", reject);
            req.end(payload);
        });
        for (const concurrent of [10, 25, 50, 100]) {
            resetDB();
            const results: Record<string, number[]> = {}, errors: Record<string, number> = {};
            const cpu = process.cpuUsage(), start = performance.now();
            let rssPeak = process.memoryUsage().rss, heapPeak = process.memoryUsage().heapUsed;
            const sampler = setInterval(() => {
                const memory = process.memoryUsage();
                rssPeak = Math.max(rssPeak, memory.rss); heapPeak = Math.max(heapPeak, memory.heapUsed);
            }, 50);
            async function call(u: UserFixture, label: string, method: string, path: string, body?: object) {
                const res = await request(u, method, path, body);
                (results[label] ??= []).push(res.ms);
                if (res.status !== 200) errors[label + ":" + res.status + ":" + (res.code ?? "")] =
                    (errors[label + ":" + res.status + ":" + (res.code ?? "")] ?? 0) + 1;
                return res;
            }
            try {
                await Promise.all(users.slice(0, concurrent).map(async u => {
                    for (let repeat = 0; repeat < 2; repeat++) {
                        await call(u, "auth", "GET", "/auth/session");
                        await call(u, "history", "GET", "/exercises/" + slugs[0] + "/history?limit=20");
                        await call(u, "analytics", "GET", "/analytics/workload?range=last-90");
                        await call(u, "recommendation", "GET", "/ai/recommendations/" + u.historyId);
                    }
                    const started = await call(u, "start", "POST", "/workouts/start", { mode: "unscheduled", programId: u.programId, workoutDayId: u.dayId });
                    if (started.status !== 200) return;
                    const sid = started.data._id;
                    const updated = await call(u, "set", "PATCH", "/workouts/" + sid + "/exercises/0/sets/1",
                        { weight: 40, reps: 8, loadUnit: "kg", completed: true, version: started.data.__v });
                    await call(u, "active", "GET", "/workouts/active");
                    await call(u, "cancel", "PATCH", "/workouts/" + sid + "/cancel", { version: updated.data?.__v });
                }));
            } finally { clearInterval(sampler); }
            const seconds = (performance.now() - start) / 1000, usage = process.cpuUsage(cpu);
            const all = Object.values(results).flat();
            report("load", { concurrent, ...stats(all), requests: all.length, seconds: round(seconds),
                rps: round(all.length / seconds), errors, db: stats(dbTimes), dbCalls: { ...counts },
                cpuOneCorePct: round((usage.user + usage.system) / (seconds * 10000)),
                rssPeakMiB: round(rssPeak / 1048576), heapPeakMiB: round(heapPeak / 1048576),
                byRoute: Object.fromEntries(Object.entries(results).map(([key, times]) => [key, stats(times)])),
            });
            expect(errors).toEqual({});
            expect(all.length).toBe(concurrent * 12);
        }
        let providerCalls = 0;
        let failure: "TIMEOUT" | "RATE_LIMITED" | "UNAVAILABLE" | null = null;
        vi.mocked(createGroqProvider).mockReturnValue({ generateStructured: async (payload: StructuredAIRequest) => {
            providerCalls++;
            if (failure) throw new AIProviderError(failure);
            await delay(25);
            const output = syntheticNoTarget();
            const template = output.exercises[0];
            output.exercises = slugs.map((_slug, i) => ({ ...template, slotIndex: i, exerciseRef: "exercise" + (i + 1) }));
            return { provider: "groq", model: GROQ_MODEL, output, latencyMs: 25,
                usage: { inputTokens: null, outputTokens: null, totalTokens: null },
                requestBudget: buildBudgetedGroqRequest(payload).requestBudget };
        } });
        async function checkIn(u: UserFixture) {
            await grantAIConsent(u.owner, { accepted: true, disclosureVersion: AI_CONSENT_VERSION, expectedRevision: 0 });
            const { target } = await getAICheckInForm(u.owner);
            return { version: AI_CHECK_IN_VERSION, target, fatigue: "moderate", recovery: "fair",
                symptoms: { chestPainOrPressure: "no", unusualBreathlessness: "no", dizzinessOrFaintness: "no", significantPainOrInjury: "no", otherConcerningSymptoms: "no" } };
        }
        const firstUsers = users.slice(0, 10);
        const checkins = await Promise.all(firstUsers.map(checkIn));
        const generation = await Promise.all(firstUsers.map((u, i) => request(u, "POST", "/ai/recommendations", { checkIn: checkins[i] })));
        expect(generation.map(r => r.status)).toEqual(Array(10).fill(201));
        expect(providerCalls).toBe(10);
        const reuse = await Promise.all(firstUsers.map((u, i) => request(u, "POST", "/ai/recommendations", { checkIn: checkins[i] })));
        expect(reuse.map(r => r.status)).toEqual(Array(10).fill(200));
        expect(providerCalls).toBe(10);
        report("mockAI", { generation: stats(generation.map(r => r.ms)), reuse: stats(reuse.map(r => r.ms)),
            requestBytes: generation.map(r => r.data.revision.requestBudget.requestBytes), mockProviderMs: 25, providerCalls });
        const duplicate = users[10], duplicateInput = await checkIn(duplicate);
        const duplicateResults = await Promise.all([1, 2].map(() => request(duplicate, "POST", "/ai/recommendations", { checkIn: duplicateInput })));
        expect(duplicateResults.some(r => r.status === 201)).toBe(true);
        expect(duplicateResults.every(r => [200, 201, 409].includes(r.status))).toBe(true);
        expect(providerCalls).toBe(11);
        const failures = [];
        for (const [i, code] of (["TIMEOUT", "RATE_LIMITED", "UNAVAILABLE"] as const).entries()) {
            const u = users[11 + i], input = await checkIn(u);
            failure = code;
            const res = await request(u, "POST", "/ai/recommendations", { checkIn: input });
            expect(res.code).toBe(code);
            const manual = await request(u, "GET", "/workouts/active");
            expect(manual.status).toBe(200);
            const started = await request(u, "POST", "/workouts/start", { mode: "unscheduled", programId: u.programId, workoutDayId: u.dayId });
            expect(started.status).toBe(200);
            const sid = started.data._id;
            const saved = await request(u, "PATCH", "/workouts/" + sid + "/exercises/0/sets/1",
                { weight: 40, reps: 8, loadUnit: "kg", completed: true, version: started.data.__v });
            expect(saved.status).toBe(200);
            expect((await request(u, "PATCH", "/workouts/" + sid + "/cancel", { version: saved.data.__v })).status).toBe(200);
            failures.push({ code: res.code, status: res.status, manual: manual.status, manualWrite: saved.status });
        }
        failure = null;
        expect(providerCalls).toBe(14);
        const ownerLimit = await Promise.all(Array.from({ length: 7 }, () => request(users[14], "POST", "/ai/recommendations", {})));
        expect(ownerLimit.filter(r => r.status === 400)).toHaveLength(6);
        expect(ownerLimit.filter(r => r.status === 429)).toHaveLength(1);
        const shared = await Promise.all(users.filter((_u, i) => i !== 14).map(u => request(u, "POST", "/ai/recommendations", {})));
        // 25 prior generation admissions + six owner-limit admissions = 31, leaving 29.
        expect(shared.filter(r => r.status === 400)).toHaveLength(29);
        expect(shared.filter(r => r.status === 429)).toHaveLength(70);
        expect(providerCalls).toBe(14);
        report("reliability", { duplicate: duplicateResults.map(r => r.status), providerCalls, failures,
            ownerAllowed: 6, ownerRejected: 1, sharedAllowed: 29, sharedRejected: 70 });
        if (reference) {
            const originalReport = await import("../../src/services/analytics/" + "phase07-report.generated.ts") as typeof import("../../src/services/analytics/report.ts");
            // Same-process paired runs remove most runner differences. Alternate
            // execution order, use identical records and a fixed clock for AI.
            // Run after the HTTP workload so these probes do not warm one side.
            for (const n of sizes) {
                const u = users.find(x => x.n === n)!;
                const original = await reference.buildUpcomingWorkoutContext(u.owner, now);
                const optimized = await buildUpcomingWorkoutContext(u.owner, now);
                expect(optimized).toEqual(original);
                report("contextParity", { history: n, identicalProjectionAndBindings: true, bytes: optimized.localOnly.bytes });
                const oldWorkload = await originalReport.getAnalytics(u.owner, "workload", { range: "last-90" });
                const newWorkload = await getAnalytics(u.owner, "workload", { range: "last-90" });
                expect(newWorkload).toEqual(oldWorkload);
                for (const [label, before, after] of [
                    ["context", () => reference.buildUpcomingWorkoutContext(u.owner, now), () => buildUpcomingWorkoutContext(u.owner, now)],
                    ["workload", () => originalReport.getAnalytics(u.owner, "workload", { range: "last-90" }), () => getAnalytics(u.owner, "workload", { range: "last-90" })],
                ] as const) {
                    const times = [[], []] as number[][];
                    const calls = [before, after];
                    for (let i = 0; i < 20; i++) {
                        for (const side of [i % 2, 1 - i % 2]) {
                            const t = performance.now(); await calls[side]();
                            times[side].push(performance.now() - t);
                        }
                    }
                    report("paired", { label, history: n, before: stats(times[0]), after: stats(times[1]) });
                }
            }
        }
        // A disconnected application must fail closed, then read/write again
        // after reconnecting to the same disposable DB. No production outage.
        const historyCount = await AIRecommendationHistory.countDocuments();
        await mongoose.disconnect();
        const disconnected = await request(users[0], "GET", "/workouts/active");
        expect(disconnected.status).toBe(500);
        await mongoose.connect(db.getUri("GymTracker_Performance_Synthetic"));
        const recovered = await request(users[0], "GET", "/workouts/active");
        expect(recovered.status).toBe(200);
        expect(await AIRecommendationHistory.countDocuments()).toBe(historyCount);
        report("databaseRecovery", { disconnectedStatus: disconnected.status, reconnectStatus: recovered.status,
            disconnectedMs: round(disconnected.ms), historyPreserved: true });
        // Actual process replacement on the same synthetic DB. Authenticate
        // with the existing cookie, read the same persisted history, and prove
        // the documented *process-local* generation allowance resets.
        const parentPort = port;
        async function inFreshProcess<T>(fn: () => Promise<T>) {
            const child = fork(fileURLToPath(new URL("./restart-child.mjs", import.meta.url)), [], {
                execArgv: ["--import", "tsx"], stdio: ["ignore", "inherit", "inherit", "ipc"],
                env: { PATH: process.env.PATH, NODE_ENV: "test", FRONTEND_ORIGINS: "http://localhost:5173",
                    SERVE_FRONTEND: "false", GT_SYNTHETIC_MONGO_URI: db.getUri("GymTracker_Performance_Synthetic") },
            });
            try {
                const [message] = await once(child, "message", { signal: AbortSignal.timeout(20000) });
                port = message.port;
                return await fn();
            } finally {
                port = parentPort;
                if (child.exitCode === null && child.signalCode === null) {
                    const exited = once(child, "exit");
                    child.kill();
                    await exited;
                }
            }
        }
        const restartedUser = users[0];
        const prior = await inFreshProcess(async () => {
            const detail = await request(restartedUser, "GET", "/ai/recommendations/" + restartedUser.historyId);
            expect(detail.status).toBe(200);
            const checks = await Promise.all(Array.from({ length: 7 }, () =>
                request(restartedUser, "POST", "/ai/recommendations", {})));
            expect(checks.filter(r => r.status === 400)).toHaveLength(6);
            expect(checks.filter(r => r.status === 429)).toHaveLength(1);
            return detail.data;
        });
        await inFreshProcess(async () => {
            const detail = await request(restartedUser, "GET", "/ai/recommendations/" + restartedUser.historyId);
            expect(detail.status).toBe(200);
            expect(detail.data.revision).toEqual(prior.revision);
            expect((await request(restartedUser, "POST", "/ai/recommendations", {})).status).toBe(400);
        });
        report("processRestart", { persistedAuthenticationAndRevision: true, limiterCountersReset: true });
    } finally {
        if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
        await mongoose.disconnect();
        await db.stop();
    }
});
