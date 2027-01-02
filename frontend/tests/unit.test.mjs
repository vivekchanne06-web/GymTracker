import test from "node:test";
import assert from "node:assert/strict";
import { restoreTimer } from "../src/utils/timer.ts";
import {
    setUnits,
    formatDuration,
    formatWeight,
    formatMeasurement,
    formatTimer,
} from "../src/utils/format.ts";
import { dayStatus, weekOf } from "../src/utils/week.ts";
import { getIndiaDate, setTimezone } from "../src/utils/date.ts";
import { getErrorMessage, isConflictError } from "../src/utils/apiError.ts";
import { readFile } from "node:fs/promises";

test("rest timer restores wall-clock deadlines and paused state", () => {
    const saved = { durationSeconds: 60, deadline: 61000, remainingMs: null };
    assert.equal(restoreTimer(JSON.stringify(saved), 60, 16000).remainingMs, 45000);
    assert.deepEqual(restoreTimer(JSON.stringify(saved), 60, 62000), {
        durationSeconds: 60,
        deadline: null,
        remainingMs: 0,
    });
    const paused = { durationSeconds: 90, deadline: null, remainingMs: 34500 };
    assert.deepEqual(restoreTimer(JSON.stringify(paused), 60, 999999), paused);
    for (const raw of ["bad", "[]", "null", null]) assert.equal(restoreTimer(raw, 60, 0).remainingMs, 60000);
});
test("metrics retain zero and distinguish missing measurements", () => {
    assert.equal(formatMeasurement(null), "N/A");
    assert.equal(formatWeight(0), "0 kg");
    assert.equal(formatTimer(59.2), "01:00");
    assert.equal(formatDuration(61), "1h 1m");
});
test("Indian calendar rolls over at local midnight", () => {
    setTimezone("Asia/Kolkata");
    assert.equal(getIndiaDate(new Date("2026-12-12T18:29:59Z")), "2026-12-12");
    assert.equal(getIndiaDate(new Date("2026-12-12T18:30:00Z")), "2026-12-13");
});
test("request errors retain server guidance and classify conflicts", () => {
    const error = { isAxiosError: true, response: { status: 409, data: { message: "Refresh workout" } } };
    assert.ok(isConflictError(error));
    assert.equal(getErrorMessage(error), "Refresh workout");
    assert.match(getErrorMessage({ isAxiosError: true }), /connection/);
});
test("Android manifest points to actual square icons of each declared size", async () => {
    const m = JSON.parse(await readFile("public/manifest.webmanifest"));
    assert.equal(m.display, "standalone");
    for (const icon of m.icons) {
        const png = await readFile("public" + icon.src);
        assert.equal(icon.sizes, png.readUInt32BE(16) + "x" + png.readUInt32BE(20));
    }
});

test("drafts retain empty and zero entries only for the matching workout revision", async () => {
    const { readWorkoutDraft } = await import("../src/utils/workoutDraft.ts");
    const raw = JSON.stringify({
        sessionId: "training-a",
        revision: 4,
        fields: [["row/weight", "0"], ["row/reps", ""], null, ["row/bad", 2]],
    });
    assert.deepEqual(
        [...readWorkoutDraft(raw, "training-a", 4)],
        [
            ["row/weight", "0"],
            ["row/reps", ""],
        ],
    );
    for (const [data, id, revision] of [
        [raw, "training-b", 4],
        [raw, "training-a", 5],
        ["broken", "training-a", 4],
        [null, "training-a", 4],
    ]) {
        assert.equal(readWorkoutDraft(data, id, revision).size, 0);
    }
});

test("extra exercise selections belong to the current workout", async () => {
    const { readExtraExercise } = await import("../src/utils/workoutDraft.ts");
    const fields = { selectedSlug: "pull-up", sets: 4, perSide: true };
    const saved = JSON.stringify({ sessionId: "first", ...fields });
    assert.deepEqual(readExtraExercise(saved, "first"), fields);
    for (const raw of [saved.replace("first", "another"), "broken", null]) {
        assert.deepEqual(readExtraExercise(raw, "first"), { selectedSlug: "", sets: 3, perSide: false });
    }
});
test("account timezone can change without reloading the bundle", () => {
    setTimezone("America/Los_Angeles");
    assert.equal(getIndiaDate(new Date("2026-12-01T00:14Z")), "2026-11-30");
});
test("training week crosses year boundaries", () =>
    assert.deepEqual(weekOf("2027-01-03"), [
        "2026-12-28",
        "2026-12-29",
        "2026-12-30",
        "2026-12-31",
        "2027-01-01",
        "2027-01-02",
        "2027-01-03",
    ]));
test("training week includes leap day", () => assert.equal(weekOf("2028-03-01")[1], "2028-02-29"));
test("display units preserve missing mass and convert recorded values", () => {
    setUnits("imperial");
    assert.equal(formatWeight(0.45359237), "1 lb");
    assert.equal(formatWeight(null), "N/A");
    setUnits("metric");
    assert.equal(formatMeasurement(10), "25.4 cm");
    setUnits("native");
});

test("weekly calendar retains partial training and distinguishes schedule gaps", () => {
    const day = { completed: 0, partial: 0, occurrence: "rest" };
    assert.equal(dayStatus(day), "Rest Day");
    assert.equal(dayStatus({ ...day, partial: 1 }, "Completed"), "Partially Completed");
    assert.equal(dayStatus({ ...day, completed: 1 }), "Completed");
    assert.equal(dayStatus({ ...day, occurrence: "missed" }), "Automatically Skipped");
    assert.equal(dayStatus({ ...day, occurrence: "rescheduled" }), "Rescheduled");
    assert.equal(dayStatus(undefined), undefined);
    assert.equal(dayStatus(undefined, "Scheduled"), "Scheduled");
});

test("local artwork and install icons have complete SVG documents", async () => {
    for (const path of [
        "src/assets/buddy.svg",
        "src/assets/equipment.svg",
        "src/assets/recovery.svg",
        "public/favicon.svg",
    ]) {
        const svg = await readFile(path, "utf8");
        assert.match(svg.trim(), /^<svg .*<\/svg>$/s);
    }
});

import { accepted, totals, duration } from "../src/components/workout/logging.ts";

test("workout targets require a selected matching movement, option and tracking configuration", () => {
    const move = {
        exerciseSlug: "press",
        trackingType: "Weight and Reps",
        perSide: false,
        plannedSlotIndex: 0,
    };
    const decision = {
        selected: true,
        action: "accept",
        target: { kind: "exercise", slotIndex: 0, optionIndex: 1 },
    };
    const data = {
        decisions: [decision],
        recommendedExercises: [
            {
                ...move,
                slotIndex: 0,
                optionIndex: 1,
                targets: {
                    load: { min: 40, max: 40, unit: "kg", basis: "total-external" },
                    reps: { min: 8, max: 10 },
                },
            },
        ],
    };
    assert.deepEqual(accepted(data, move).values, { weight: "40", reps: "8" });
    for (const mismatch of [
        { exerciseSlug: "row" },
        { trackingType: "Reps" },
        { perSide: true },
        { plannedSlotIndex: 1 },
    ]) {
        assert.equal(accepted(data, { ...move, ...mismatch }), undefined);
    }
    decision.selected = false;
    assert.equal(accepted(data, move), undefined);
    decision.selected = true;
    decision.action = "override";
    decision.manualTargets = { reps: 7 };
    assert.deepEqual(accepted(data, move).values, { reps: "7" });
});

test("the last performed set excludes skipped work from automatic rest and pauses stop duration", () => {
    const session = {
        startedAt: "2025-01-01T10:00:00Z",
        pausedAt: "2025-01-01T10:10:00Z",
        pausedDurationMs: 30000,
        exercises: [
            { sets: [{ completed: true }, { status: "skipped" }] },
            { skipped: true, sets: [{ completed: false }] },
        ],
    };
    assert.deepEqual(totals(session), { count: 1, remaining: 0, skipped: 2, total: 3 });
    assert.equal(duration(session, Date.parse("2025-01-01T11:00:00Z")), 570);
});
