import { describe, expect, it } from "vitest";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { ExerciseCategory, TrackingType } from "../../types/exercise.types.ts";
import { validateExerciseFilters, validateCustomExercise } from "../../validators/exercise.validator.ts";

describe("Exercise catalog", () => {
    it("provides structured metadata and valid alternatives in all categories", () => {
        const bySlug = new Map(exerciseSeed.map(exercise => [exercise.slug, exercise]));
        expect(bySlug.size).toBe(exerciseSeed.length);
        expect(exerciseSeed.length).toBe(288);
        expect(new Set(exerciseSeed.map(exercise => exercise.category))).toEqual(new Set(Object.values(ExerciseCategory)));
        for (const exercise of exerciseSeed) {
            expect(exercise).toMatchObject({ isActive: true, perSide: expect.any(Boolean) });
            expect(exercise.instructions?.length).toBeGreaterThan(0);
            expect(exercise.aliases?.length).toBeGreaterThan(0);
            expect(exercise.secondaryMuscles.some(m => exercise.primaryMuscles.includes(m))).toBe(false);
            expect(exercise.difficulty).toBeTruthy();
            expect(exercise.movementPattern).toBeTruthy();
            for (const slug of exercise.alternatives) {
                expect(slug).not.toBe(exercise.slug);
                expect(bySlug.has(slug)).toBe(true);
            }
        }
        expect(bySlug.get("treadmill-run")?.trackingType).toBe(TrackingType.DURATION_DISTANCE);
        expect(bySlug.get("band-row")?.trackingType).toBe(TrackingType.RESISTANCE_REPS);
        expect(bySlug.get("side-plank")?.perSide).toBe(true);
    });

    it("validates filters, pagination and custom metadata, ignoring client ownership", () => {
        expect(validateExerciseFilters({ category: "Cardio", page: "2", limit: "10", difficulty: "Beginner" }))
            .toMatchObject({ category: "Cardio", page: 2, limit: 10, difficulty: "Beginner" });
        for (const query of [{ limit: "0" }, { limit: "201" }, { page: "1.5" }, { page: ["1"] },
            { difficulty: "Unknown" }, { category: "invalid" }, { movementPattern: "unknown" }]) {
            expect(() => validateExerciseFilters(query)).toThrow();
        }
        const example = exerciseSeed.find(exercise => exercise.slug === "band-row")!;
        const validated = validateCustomExercise({ ...example, name: "  My row  ", slug: "spoof", userId: "spoof" });
        expect(validated.name).toBe("My row");
        expect(validated).not.toHaveProperty("slug");
        expect(validated).not.toHaveProperty("userId");
        for (const invalid of [null, { ...example, name: "" }, { ...example, primaryMuscles: [] },
            { ...example, instructions: [] }, { ...example, category: "Cardio" },
            { ...example, perSide: "true" }, { ...example, alternatives: ["$bad"] }]) {
            expect(() => validateCustomExercise(invalid)).toThrow();
        }
    });
});
