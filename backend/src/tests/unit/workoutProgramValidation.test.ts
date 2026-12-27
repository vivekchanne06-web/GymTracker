import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import { Types } from "mongoose";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";

import {
    validateWorkoutExerciseSlots,
    validateWorkoutProgramInput
} from "../../validators/workoutProgram.validator.ts";

import {
    listWorkoutTemplates,
    getWorkoutTemplate
} from "../../data/workoutTemplates.ts";

import { exerciseSeed } from "../../seeds/exercise.seed.ts";

const { findExercises } = vi.hoisted(() => ({
    findExercises: vi.fn()
}));

vi.mock("../../services/exercise.service.ts", () => ({
    getExercisesBySlugs: findExercises
}));

import {
    validateProgramExercises
} from "../../services/workoutProgram.service.ts";

const userId = new Types.ObjectId().toString();

const createSlot = (slug = "barbell-bench-press") => ({
    name: "Exercise",
    sets: 3,
    options: [
        {
            exerciseSlug: slug,
            minReps: 8,
            maxReps: 12
        }
    ]
});

beforeEach(() => {
    findExercises.mockReset();

    findExercises.mockImplementation(
        async (_userId: string, slugs: string[]) =>
            exerciseSeed.filter(
                exercise => slugs.includes(exercise.slug)
            )
    );
});

describe("Workout Program Validation", () => {

    it("uses the default rest duration", () => {
        const result = validateWorkoutExerciseSlots(
            [createSlot()],
            120
        );

        expect(result[0]?.options[0]?.restSeconds).toBe(120);
    });

    it("rejects excessive combined sets", () => {
        expect(() => validateWorkoutExerciseSlots([
            {
                ...createSlot(),
                sets: 29,
                warmupSets: 2
            }
        ], 90)).toThrow("Invalid total set count");
    });

    it("rejects duplicate exercise slots", () => {
        expect(() => validateWorkoutExerciseSlots(
            [createSlot(), createSlot()],
            90
        )).toThrow("Invalid duplicate exercise slot");
    });

    it("rejects invalid repetition ranges", () => {
        const slot = createSlot();

        slot.options[0]!.minReps = 15;

        expect(() => validateWorkoutExerciseSlots(
            [slot],
            90
        )).toThrow("Invalid repetition range");
    });

    it("rejects targets incompatible with tracking type", async () => {
        await expect(validateProgramExercises(
            userId,
            [createSlot("plank")],
            90
        )).rejects.toThrow(
            "Invalid repetition targets for exercise"
        );
    });

    it("validates owner-specific option configuration against the actual catalog movement", async () => {
        const loadProgression = { equipmentContextId: "rack-1", unit: "kg", basis: WorkoutLoadBasis.TOTAL, increment: 2.5, maxLoad: 100 };
        const slot = createSlot();
        const result = await validateProgramExercises(userId, [{ ...slot, options: [{ ...slot.options[0], loadProgression }] }], 90);
        expect(result[0].options[0].loadProgression).toEqual({ ...loadProgression, implementCount: null });
        const incompatible = { ...loadProgression, basis: WorkoutLoadBasis.DUMBBELL, implementCount: 2 };
        await expect(validateProgramExercises(userId, [{ ...slot, options: [{ ...slot.options[0], loadProgression: incompatible }] }], 90))
            .rejects.toThrow("Invalid equipment load progression for exercise");
    });
    it("rejects exercises unavailable to the user", async () => {
        const slug = `custom-${new Types.ObjectId()}`;

        await expect(validateProgramExercises(
            userId,
            [createSlot(slug)],
            90
        )).rejects.toThrow("Invalid exercise reference");

        expect(findExercises).toHaveBeenCalledWith(
            userId,
            [slug],
            true
        );
    });

    it("rejects newly selected archived exercises", async () => {
        findExercises.mockResolvedValueOnce([
            {
                slug: "barbell-bench-press",
                isActive: false
            }
        ]);

        await expect(validateProgramExercises(
            userId,
            [createSlot()],
            90
        )).rejects.toThrow(
            "Invalid archived exercise reference"
        );
    });

    it("ignores server-controlled program fields", () => {
        const result = validateWorkoutProgramInput({
            name: "My Program",
            days: [],
            userId: new Types.ObjectId(),
            source: "ai",
            isArchived: true,
            version: 100
        });

        expect(result).not.toHaveProperty("userId");
        expect(result).not.toHaveProperty("source");
        expect(result).not.toHaveProperty("isArchived");
        expect(result).not.toHaveProperty("version");
    });
});

describe("Workout Templates", () => {

    it("contains eleven unique template choices", () => {
        const templates = listWorkoutTemplates();

        expect(templates).toHaveLength(11);

        expect(
            new Set(templates.map(template => template.id)).size
        ).toBe(11);
    });

    it("protects the original template from mutation", () => {
        const template = getWorkoutTemplate("push-pull-legs")!;

        template.days[0]!.name = "Modified Push";

        expect(
            getWorkoutTemplate("push-pull-legs")?.days[0]?.name
        ).toBe("Push");
    });

    it("validates all template exercise references and targets", async () => {
        for (const template of listWorkoutTemplates()) {
            for (const day of template.days) {
                await expect(validateProgramExercises(
                    userId,
                    day.exercises,
                    90
                )).resolves.toHaveLength(day.exercises.length);
            }
        }
    });
});