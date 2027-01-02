import { beforeEach, describe, expect, it, vi } from "vitest";
import { Equipment, ExerciseType, MuscleGroup, TrackingType, type IExercise } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import Profile from "../../models/profile.model.ts";
import { getExercisesBySlugs } from "../../services/exercise.service.ts";
import { compatiblePreviousStrength, MAX_PREVIOUS_STRENGTH_ENTRIES, validatePreviousStrengthEntries } from "../../validators/previousStrength.validator.ts";

vi.mock("../../services/exercise.service.ts");
const owner = "100000000000000000000001";
const today = "2026-12-27";
const bench: IExercise = {
    slug: "bench", name: "Bench", equipment: Equipment.BARBELL,
    trackingType: TrackingType.WEIGHT_REPS, exerciseType: ExerciseType.COMPOUND,
    primaryMuscles: [MuscleGroup.CHEST], secondaryMuscles: [], alternatives: [],
};
const entry = { exerciseSlug: "bench", weight: 80, loadUnit: "kg", loadBasis: WorkoutLoadBasis.TOTAL, reps: 5, performedOn: "2025-12-27" };
const validate = (value: unknown) => validatePreviousStrengthEntries(owner, value, today);
function catalog(...exercises: IExercise[]) {
    vi.mocked(getExercisesBySlugs).mockResolvedValue(exercises as Awaited<ReturnType<typeof getExercisesBySlugs>>);
}

beforeEach(() => {
    vi.resetAllMocks();
    catalog(bench);
});

describe("structured self-reported previous strength", () => {
    it("snapshots only catalog metadata and raw readings for the authenticated owner", async () => {
        const [saved] = await validate([entry]);
        expect(getExercisesBySlugs).toHaveBeenCalledWith(owner, ["bench"]);
        expect(saved).toEqual({ ...entry, source: "self-reported", trackingType: bench.trackingType, equipment: bench.equipment, exerciseType: bench.exerciseType, perSide: false });
        expect(compatiblePreviousStrength(saved, bench, today)).toEqual(saved);
    });

    it("keeps old profiles unchanged and stores bounded structured fields without synthetic IDs", async () => {
        const legacy = new Profile({ userId: owner, previousStrength: "legacy text" });
        await expect(legacy.validate()).resolves.toBeUndefined();
        expect(legacy.toObject()).not.toHaveProperty("previousStrengthEntries");
        const [saved] = await validate([entry]);
        const document = new Profile({ userId: owner, previousStrengthEntries: [saved] });
        await expect(document.validate()).resolves.toBeUndefined();
        expect(document.toObject().previousStrengthEntries).toEqual([saved]);
        await expect(new Profile({ userId: owner, previousStrengthEntries: [saved, saved] }).validate()).rejects.toThrow();
        await expect(new Profile({ userId: owner, previousStrengthEntries: [{ ...saved, weight: -1 }] }).validate()).rejects.toThrow();
    });

    it("clears the list without querying the catalog", async () => {
        expect(await validate([])).toEqual([]);
        expect(getExercisesBySlugs).not.toHaveBeenCalled();
    });

    it.each([
        null, {}, "80 kg", [null], [[]], [{ ...entry, exerciseSlug: 1 }], [{ ...entry, exerciseSlug: " ${private}" }],
        [entry, entry], Array.from({ length: MAX_PREVIOUS_STRENGTH_ENTRIES + 1 }, () => entry),
        [{ ...entry, source: "recorded" }], [{ ...entry, userId: owner }], [{ ...entry, trackingType: "Reps" }],
        [{ ...entry, notes: "private data" }], [{ ...entry, weight: "80" }], [{ ...entry, weight: NaN }],
        [{ ...entry, weight: Infinity }], [{ ...entry, weight: -1 }], [{ ...entry, weight: 3001 }],
        [{ ...entry, reps: 0 }], [{ ...entry, reps: 2.5 }], [{ ...entry, reps: 10001 }],
        [{ ...entry, weight: undefined }], [{ ...entry, loadUnit: "stone" }], [{ ...entry, loadBasis: "unknown" }],
        [{ ...entry, loadBasis: WorkoutLoadBasis.DUMBBELL }], [{ ...entry, loadBasis: WorkoutLoadBasis.ADDED }],
        [{ ...entry, durationSeconds: 60 }], [{ ...entry, resistance: 2 }],
        [{ ...entry, performedOn: "2026-02-30" }], [{ ...entry, performedOn: "2026-12-28" }],
    ].map(value => [value]))("rejects invalid fields, spoofing and duplicate entries (%j)", async (value) => {
        await expect(validate(value)).rejects.toThrow("Invalid previousStrengthEntries");
    });

    it("rejects nonvisible, archived or unknown exercises without exposing ownership", async () => {
        catalog();
        await expect(validate([{ ...entry, exerciseSlug: "custom-100000000000000000000000" }])).rejects.toThrow("Invalid previousStrengthEntries");
        expect(getExercisesBySlugs).toHaveBeenCalledWith(owner, ["custom-100000000000000000000000"]);
    });

    it("preserves load units and basis, permits unknown date and zero external load", async () => {
        const { performedOn, ...withoutDate } = entry;
        const [saved] = await validate([{ ...withoutDate, weight: 0, loadUnit: "lb", loadBasis: WorkoutLoadBasis.SIDE }]);
        expect(saved).toMatchObject({ weight: 0, loadUnit: "lb", loadBasis: WorkoutLoadBasis.SIDE });
        expect(saved).not.toHaveProperty("performedOn");
        catalog({ ...bench, equipment: Equipment.DUMBBELL, perSide: true });
        const [db] = await validate([{ ...entry, loadBasis: WorkoutLoadBasis.DUMBBELL }]);
        expect(db.perSide).toBe(true);
        catalog({ ...bench, equipment: Equipment.MACHINE });
        await expect(validate([{ ...entry, loadBasis: WorkoutLoadBasis.SIDE }])).rejects.toThrow();
    });

    it.each([
        [TrackingType.REPS, { reps: 8 }],
        [TrackingType.DURATION, { durationSeconds: 45 }],
        [TrackingType.WEIGHT_DURATION, { durationSeconds: 45, weight: 10, loadUnit: "kg", loadBasis: WorkoutLoadBasis.TOTAL }],
        [TrackingType.DURATION_DISTANCE, { durationSeconds: 600, distanceKm: 1 }],
        [TrackingType.DURATION_RESISTANCE, { durationSeconds: 600, resistance: 3 }],
        [TrackingType.RESISTANCE_REPS, { reps: 8, resistance: 4 }],
    ] as const)("accepts the correct metrics for %s and rejects missing metrics", async (trackingType, reading) => {
        catalog({ ...bench, trackingType });
        const [saved] = await validate([{ exerciseSlug: "bench", ...reading }]);
        expect(saved).toMatchObject(reading);
        await expect(validate([{ exerciseSlug: "bench" }])).rejects.toThrow();
    });

    it("requires explicit added/assistance load for bodyweight and disallows load metadata without weight", async () => {
        catalog({ ...bench, equipment: Equipment.BODYWEIGHT, exerciseType: ExerciseType.CALISTHENICS, trackingType: TrackingType.REPS });
        const body = { exerciseSlug: "bench", reps: 8, weight: 10, loadUnit: "kg" };
        for (const basis of [WorkoutLoadBasis.ADDED, WorkoutLoadBasis.ASSISTANCE]) {
            expect((await validate([{ ...body, loadBasis: basis }]))[0].loadBasis).toBe(basis);
        }
        await expect(validate([{ ...body, loadBasis: WorkoutLoadBasis.TOTAL }])).rejects.toThrow();
        await expect(validate([{ exerciseSlug: "bench", reps: 8, loadUnit: "kg" }])).rejects.toThrow();
        await expect(validate([{ exerciseSlug: "bench", reps: 8, weight: 10 }])).rejects.toThrow();
    });

    it("omits stale, malformed or incompatible snapshots from context", async () => {
        const [saved] = await validate([entry]);
        expect(compatiblePreviousStrength(saved, { ...bench, perSide: true }, today)).toBeNull();
        expect(compatiblePreviousStrength(saved, { ...bench, equipment: Equipment.MACHINE }, today)).toBeNull();
        expect(compatiblePreviousStrength(saved, { ...bench, trackingType: TrackingType.DURATION }, today)).toBeNull();
        expect(compatiblePreviousStrength(saved, { ...bench, exerciseType: ExerciseType.ISOLATION }, today)).toBeNull();
        expect(compatiblePreviousStrength(saved, { ...bench, slug: "other" }, today)).toBeNull();
        expect(compatiblePreviousStrength({ ...saved, reps: -2 }, bench, today)).toBeNull();
        expect(compatiblePreviousStrength({ ...saved, performedOn: "2027-01-01" }, bench, today)).toBeNull();
    });
});
