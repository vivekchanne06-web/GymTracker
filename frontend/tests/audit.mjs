import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { preview } from "vite";

// Keep performance measurements repeatable and independent of personal records.
const dashboard = {
    profile: { name: "Test athlete" },
    today: { date: "2026-12-10", status: "Ready", canStartWorkout: true, canSkipWorkout: true },
    activeWorkout: null,
    analytics: { workouts: { daily: [] }, consistency: { calendar: [] }, exerciseTrends: [] },
    nextWorkoutPlan: { name: "Chest + Shoulders", day: 1, exercises: [{ name: "Press", sets: 3, options: [] }] },
    attendance: { completedDays: 4, skippedDays: 0, cancelledDays: 0, restDays: 1, calendar: [] },
    recentWorkouts: [],
    latestWorkoutSummary: null,
    bodyComposition: null,
    bodyProgress: null,
};

const cli = process.argv[2];
if (!cli) throw new Error("Pass the installed Lighthouse CLI JavaScript entry point.");
await mkdir("dist-e2e/audit", { recursive: true });
const server = await preview({
    mode: "e2e",
    preview: { host: "127.0.0.1", port: 0 },
    plugins: [
        {
            name: "isolated-dashboard-audit",
            configurePreviewServer({ middlewares }) {
                for (const [path, data] of Object.entries({
                    "auth/session": { userId: "fixture", sessionId: "fixture", expiresAt:new Date(Date.now()+3600000).toISOString() },
                    onboarding: { profile: dashboard.profile, onboardingCompleted: true },
                    profile: dashboard.profile,
                    "calendar/today": dashboard.today,
                    "activity/today": { today: dashboard.today.date, days: [], goals: {}, timezone: "UTC" },
                    exercises: [{ name: "Barbell Bench Press", slug: "barbell-bench-press", equipment: "Barbell" }],
                    "workout-plans/programs": [],
                    "workout-plans/schedule/current": null,
                    "workouts/preview": { exercises: dashboard.nextWorkoutPlan.exercises },
                    "workout-plans/schedule/next": null,
                })) {
                    middlewares.use("/api/v1/" + path, (_req, res) => {
                        res.setHeader("Content-Type", "application/json");
                        res.end(JSON.stringify({ success: true, data }));
                    });
                }
                middlewares.use("/api/v1/dashboard", (_req, res) => {
                    res.setHeader("Content-Type", "application/json");
                    res.end(JSON.stringify({ success: true, data: dashboard }));
                });
            },
        },
    ],
});

try {
    const report = resolve("dist-e2e/audit/lighthouse.json");
    const child = spawn(
        process.execPath,
        [
            cli,
            server.resolvedUrls.local[0],
            "--quiet",
            "--output=json",
            "--output-path=" + report,
            "--chrome-flags=--headless --disable-gpu",
        ],
        { stdio: "inherit" },
    );
    const [code] = await once(child, "exit");
    if (code !== 0) throw new Error("Lighthouse exited with code " + code);
    const result = JSON.parse(await readFile(report, "utf8"));
    if (result.runtimeError) throw new Error(result.runtimeError.message);
    for (const category of Object.values(result.categories)) {
        console.log(category.title, Math.round(category.score * 100));
    }
} finally {
    await new Promise((resolveClose) => server.httpServer.close(resolveClose));
}
