import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis as Basis } from "../../types/workoutSession.types.ts";
import { parsePlannedLoadProgression, compatibleLoadProgression } from "../../validators/loadProgression.validator.ts";
import { validateWorkoutExerciseSlots } from "../../validators/workoutProgram.validator.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";

const config = { equipmentContextId: "rack-1", unit: "kg", basis: Basis.TOTAL, increment: 2.5, maxLoad: 100, implementCount: null };
const slot = (value?: unknown) => ({ name: "Bench", sets: 3, options: [{ exerciseSlug: "barbell-bench-press", restSeconds: 90, perSide: false, minReps: 8, maxReps: 12, loadProgression: value }] });

describe("owner-declared planned equipment increment", () => {
    it("preserves explicit declaration and has no default; null clears it", () => {
        expect(parsePlannedLoadProgression(config)).toEqual(config);
        expect(parsePlannedLoadProgression(undefined)).toBeUndefined();
        expect(parsePlannedLoadProgression(null)).toBeUndefined();
        expect(validateWorkoutExerciseSlots([slot(config)], 90)[0].options[0].loadProgression).toEqual(config);
        expect(validateWorkoutExerciseSlots([slot()], 90)[0].options[0].loadProgression).toBeUndefined();
    });
    it.each([
        [], "2.5", {}, { ...config, extra: true }, { ...config, equipmentContextId: "secret space" },
        { ...config, equipmentContextId: "" }, { ...config, unit: "stone" }, { ...config, basis: Basis.ASSISTANCE },
        { ...config, increment: "2.5" }, { ...config, increment: 0 }, { ...config, increment: -1 },
        { ...config, increment: Infinity }, { ...config, increment: 0.0000001 }, { ...config, increment: 1.23456789 },
        { ...config, maxLoad: 1 }, { ...config, maxLoad: 10001 }, { ...config, maxLoad: NaN },
        { ...config, implementCount: 2 }, { ...config, basis: Basis.DUMBBELL, implementCount: null },
        { ...config, basis: Basis.DUMBBELL, implementCount: 3 }, { ...config, basis: Basis.ADDED, unit: "lb" },
    ].map(v => [v]))("rejects invalid/ambiguous configuration (%#)", v => {
        expect(() => parsePlannedLoadProgression(v)).toThrow("Invalid equipment load progression");
    });
    it("supports only compatible physical tracking modes and raw load bases", () => {
        const p = parsePlannedLoadProgression(config)!;
        const e = { equipment: Equipment.BARBELL, exerciseType: ExerciseType.COMPOUND, trackingType: TrackingType.WEIGHT_REPS };
        expect(compatibleLoadProgression(p, e, false)).toBe(true);
        expect(compatibleLoadProgression({ ...p, basis: Basis.SIDE }, e, false)).toBe(true);
        expect(compatibleLoadProgression(p, { ...e, equipment: Equipment.DUMBBELL }, false)).toBe(false);
        expect(compatibleLoadProgression({ ...p, basis: Basis.DUMBBELL, implementCount: 2 }, { ...e, equipment: Equipment.DUMBBELL }, false)).toBe(true);
        const body = { equipment: Equipment.BODYWEIGHT, exerciseType: ExerciseType.CALISTHENICS, trackingType: TrackingType.REPS };
        expect(compatibleLoadProgression({ ...p, basis: Basis.ADDED }, body, false)).toBe(true);
        expect(compatibleLoadProgression({ ...p, basis: Basis.ADDED }, body, true)).toBe(false);
        expect(compatibleLoadProgression(p, body, false)).toBe(false);
        for (const change of [{ exerciseType: ExerciseType.CARDIO }, { exerciseType: ExerciseType.MOBILITY }, { equipment: Equipment.RESISTANCE_BAND }, { trackingType: TrackingType.REPS }])
            expect(compatibleLoadProgression(p, { ...e, ...change }, false)).toBe(false);
    });
    it("validates actual Mongoose embedded plan schema and retains configuration in serialized plan", async () => {
        const data = { userId: new Types.ObjectId(), name: "Test", isDraft: false, days: [{ name: "Push", exercises: [slot(config)] }] };
        const program = new WorkoutProgram(data);
        await expect(program.validate()).resolves.toBeUndefined();
        expect(program.toObject().days[0].exercises[0].options[0].loadProgression).toEqual(config);
        const old = new WorkoutProgram({ ...data, days: [{ name: "Push", exercises: [slot()] }] });
        await expect(old.validate()).resolves.toBeUndefined();
        expect(old.toObject().days[0].exercises[0].options[0]).not.toHaveProperty("loadProgression");
        const bad = new WorkoutProgram({ ...data, days: [{ name: "Push", exercises: [slot({ ...config, increment: 0 })] }] });
        await expect(bad.validate()).rejects.toThrow("Invalid equipment load progression configuration");
    });
});
