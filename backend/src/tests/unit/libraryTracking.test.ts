import { describe, it, expect } from "vitest";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { normalizeSet } from "../../utils/analytics.ts";
import { updateWorkoutSetFields } from "../../validators/workoutSet.validator.ts";
import type { IWorkoutSet } from "../../types/workoutSession.types.ts";

function log(slug: string, fields: Record<string, unknown>, equipmentContextId?: string) {
    const exercise = exerciseSeed.find(e => e.slug === slug)!;
    const movement = { ...exercise, perSide: !!exercise.perSide, equipmentContextId };
    const set: IWorkoutSet = { setNumber: 1, completed: false };
    updateWorkoutSetFields(set, movement, { ...fields, completed: true });
    return normalizeSet(movement, set);
}

describe("Catalog load conventions", () => {
    it("counts hands independently of repetitions per leg", () => {
        const pair = { weight: 10, implementCount: 2, loadBasis: "per-dumbbell", loadUnit: "kg" };
        expect(log("dumbbell-bench-press", { ...pair, reps: 8 }).volumeKgReps).toBe(160);
        expect(log("dumbbell-step-up", { ...pair, left: { reps: 8 }, right: { reps: 6 } }).volumeKgReps).toBe(280);
        expect(log("single-arm-dumbbell-row", { ...pair, implementCount: 1, reps: 8 }).volumeKgReps).toBe(160);
        expect(log("barbell-bench-press", {weight: 50, reps: 6, loadBasis: "total-external"}).volumeKgReps).toBe(300);
    });
    it("keeps unknown Smith resistance out of volume and unbound machines out of records", () => {
        const plates = { weight: 20, reps: 8, loadBasis: "per-side" };
        expect(log("smith-machine-squat", plates, "A").volumeKgReps).toBeNull();
        expect(log("smith-machine-squat", { ...plates, equipmentWeight: 7 }, "A").volumeKgReps).toBe(376);
        for (const slug of ["smith-machine-squat", "plate-loaded-belt-squat", "selectorized-seated-chest-press", "cable-curl"]) {
            const fields = { weight: 50, reps: 8, loadBasis: "total-external" };
            expect(log(slug, fields).comparable).toBe(false);
            expect(log(slug, fields, "A").comparable).toBe(true);
        }
    });
    it("keeps added and assisted work separate", () => {
        expect(log("weighted-pull-up", { reps: 5, additionalWeight: 10, loadBasis: "added-bodyweight" }).volumeKgReps).toBe(50);
        expect(log("selectorized-assisted-dip", { reps: 8, assistanceLevel: 4 }, "A")).toMatchObject({
            basis: "assistance", volumeKgReps: null
        });
        expect(log("band-assisted-pull-up", { reps: 6, band: "green", assistanceLevel: 2 }).volumeKgReps).toBeNull();
    });
    it("accepts duration, distance, speed and incline together and requires distance", () => {
        const effort = { durationSeconds: 600, speed: 6, incline: 3 };
        expect(log("incline-hike", { ...effort, distance: 1 }).seconds).toBe(600);
        expect(() => log("incline-hike", effort)).toThrow(/Distance/);
    });
});
