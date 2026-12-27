import { describe, it, expect } from "vitest";
import { Types } from "mongoose";
import { client, signIn, userId } from "../fixtures/session.fixture.ts";
import "../setup.ts";
import Exercise from "../../models/exercise.model.ts";
import CustomExercise from "../../models/customExercise.model.ts";
import Profile from "../../models/profile.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { Equipment, ExerciseType, MuscleGroup, TrackingType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";

const { default: app } = await import("../../app.ts");
const shared = {
    slug: "test-bench", name: "Test Bench", primaryMuscles: [MuscleGroup.CHEST], secondaryMuscles: [],
    equipment: Equipment.BARBELL, trackingType: TrackingType.WEIGHT_REPS, exerciseType: ExerciseType.COMPOUND,
};
const entry = { exerciseSlug: shared.slug, weight: 55, loadUnit: "kg", loadBasis: WorkoutLoadBasis.TOTAL, reps: 8, performedOn: "2025-01-01" };

describe("previous strength profile integration", () => {
    it("saves, retrieves, exports, preserves on omission and explicitly clears without recording workouts", async () => {
        await Exercise.create(shared);
        const draft = await client(app).patch("/api/onboarding").send({
            previousStrength: "legacy unstructured strength", previousStrengthEntries: [entry], preferences: { timezone: "UTC" },
        });
        expect(draft.status).toBe(200);
        const expected = { ...entry, source: "self-reported", trackingType: shared.trackingType, equipment: shared.equipment, exerciseType: shared.exerciseType, perSide: false };
        expect(draft.body.data.profile.previousStrengthEntries).toEqual([expected]);
        expect((await Profile.findOne({ userId }))?.toObject().previousStrengthEntries).toEqual([expected]);
        expect((await client(app).get("/api/profile")).body.data.previousStrengthEntries).toEqual([expected]);
        const exported = await client(app).get("/api/account/export/profile");
        expect(exported.status).toBe(200);
        expect(exported.body.data.entries[0].profile.previousStrengthEntries).toEqual([expected]);
        const patch = await client(app).patch("/api/profile").send({ trainingExperience: "Intermediate" });
        expect(patch.body.data.previousStrengthEntries).toEqual([expected]);
        const replace = await client(app).patch("/api/profile").send({ previousStrengthEntries: [{ ...entry, weight: 60 }] });
        expect(replace.body.data.previousStrengthEntries).toEqual([{ ...expected, weight: 60 }]);
        const clear = await client(app).patch("/api/profile").send({ previousStrengthEntries: [] });
        expect(clear.status).toBe(200);
        expect(clear.body.data.previousStrengthEntries).toEqual([]);
        expect(clear.body.data.previousStrength).toBe("legacy unstructured strength");
        expect(await WorkoutSession.countDocuments({ userId })).toBe(0);
    });

    it("accepts only the owner's unarchived exercises and rejects invalid entries without partial updates", async () => {
        const other = new Types.ObjectId();
        const otherCookie = await signIn(other);
        const slug = "custom-" + new Types.ObjectId();
        await CustomExercise.create({ ...shared, slug, userId: other, normalizedName: "test bench", isArchived: false });
        const foreignEntry = { ...entry, exerciseSlug: slug };
        const accepted = await client(app, otherCookie).patch("/api/profile").send({ previousStrengthEntries: [foreignEntry] });
        expect(accepted.status).toBe(200);
        await Exercise.create(shared);
        const initial = await client(app).patch("/api/profile").send({ previousStrengthEntries: [entry], trainingExperience: "Intermediate" });
        expect(initial.status).toBe(200);
        const rejected = await client(app).patch("/api/profile").send({ previousStrengthEntries: [foreignEntry], trainingExperience: "Advanced" });
        expect(rejected.status).toBe(400);
        const after = await client(app).get("/api/profile");
        expect(after.body.data.previousStrengthEntries[0].exerciseSlug).toBe(shared.slug);
        expect(after.body.data.trainingExperience).toBe("Intermediate");
        expect((await client(app, otherCookie).get("/api/profile")).body.data.previousStrengthEntries[0].exerciseSlug).toBe(slug);
        await CustomExercise.updateOne({ slug, userId: other }, { $set: { isArchived: true } });
        expect((await client(app, otherCookie).patch("/api/profile").send({ previousStrengthEntries: [foreignEntry] })).status).toBe(400);
    });
});
