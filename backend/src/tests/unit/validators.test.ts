import { describe, it, expect } from "vitest";
import { validateExerciseFilters } from "../../validators/exercise.validator.ts";
import { MuscleGroup, Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { validateCardio } from "../../validators/cardio.validator.ts";
import { CardioType, CardioIntensity } from "../../types/workoutPlan.types.ts";
import type { ICardioSession } from "../../types/workoutSession.types.ts";
import { validateBodyMeasurement } from "../../validators/bodyMeasurement.validator.ts";
// ==========================================
// EXERCISE FILTER VALIDATION
// ==========================================

describe("Exercise Filter Validation", () => {

    // Positive testing

    it("should accept empty filters", () => {

        expect(() => validateExerciseFilters({}))
            .not.toThrow();
    });


    it("should trim the search query", () => {

        const result = validateExerciseFilters({
            search: "  bench press  "
        });

        expect(result.search).toBe("bench press");
    });


    it("should accept valid exercise filters", () => {

        const filters = {
            muscleGroup: MuscleGroup.CHEST,
            equipment: Equipment.DUMBBELL,
            exerciseType: ExerciseType.COMPOUND,
            trackingType: TrackingType.WEIGHT_REPS
        };

        const result = validateExerciseFilters(filters);

        expect(result).toMatchObject(filters);
    });


    // Negative and edge-case testing

    it.each([
        {
            name: "invalid muscle group",
            query: { muscleGroup: "Invalid" }
        },
        {
            name: "invalid equipment",
            query: { equipment: "Unknown" }
        },
        {
            name: "invalid exercise type",
            query: { exerciseType: "Invalid" }
        },
        {
            name: "invalid tracking type",
            query: { trackingType: "Invalid" }
        },
        {
            name: "incorrect enum casing",
            query: { muscleGroup: "chest" }
        },
        {
            name: "duplicate search parameters",
            query: { search: ["bench", "squat"] }
        },
        {
            name: "nested search object",
            query: { search: { value: "bench" } }
        },
        {
            name: "duplicate muscle group parameters",
            query: { muscleGroup: ["Chest", "Back"] }
        }
    ])("should reject $name", ({ query }) => {

        expect(() => validateExerciseFilters(query))
            .toThrow();

    });

});


// ==========================================
// CARDIO VALIDATION
// ==========================================

describe("Cardio Validation", () => {

    // Reusable valid test data
    const validCardio: ICardioSession = {
        type: CardioType.TREADMILL,
        intensity: CardioIntensity.MODERATE,
        durationMinutes: 15
    };


    // Positive testing

    it("should accept valid cardio data", () => {

        expect(() => validateCardio(validCardio))
            .not.toThrow();
    });


    it("should accept valid optional fields", () => {

        expect(() => validateCardio({
            ...validCardio,
            speed: 6,
            incline: 0,
            resistance: 0,
            distance: 1.5
        })).not.toThrow();
    });


    // Boundary testing

    it("should accept the minimum cardio duration", () => {

        expect(() => validateCardio({
            ...validCardio,
            durationMinutes: 1 / 60
        })).not.toThrow();
    });


    // Invalid enum values

    it("should reject invalid cardio type", () => {

        expect(() => validateCardio({
            ...validCardio,
            type: "Invalid" as CardioType
        })).toThrow("Invalid cardio type");
    });


    it("should reject invalid cardio intensity", () => {

        expect(() => validateCardio({
            ...validCardio,
            intensity: "Invalid" as CardioIntensity
        })).toThrow("Invalid cardio intensity");
    });


    // Invalid duration

    it.each([
        0,
        -10,
        NaN,
        Infinity,
        1 / 120
    ])("should reject duration %s", (duration) => {

        expect(() => validateCardio({
            ...validCardio,
            durationMinutes: duration
        })).toThrow("Invalid cardio duration");
    });


    // Invalid optional numeric fields

    const optionalFields = [
        "speed",
        "incline",
        "resistance",
        "distance"
    ] as const;


    describe.each(optionalFields)("%s validation", (field) => {

        it.each([
            -1,
            NaN,
            Infinity
        ])("should reject value %s", (value) => {

            expect(() => validateCardio({
                ...validCardio,
                [field]: value
            })).toThrow();
        });

    });

});


// ==========================================
// BODY MEASUREMENT VALIDATION
// ==========================================

describe("Body Measurement Validation", () => {

    const validMeasurement = {
        weight: 75,
        waist: 32,
        neck: 14,
        bodyFatPercentage: 20
    };


    // ==========================================
    // POSITIVE TESTING
    // ==========================================

    it("should accept weight as the only required field", () => {

        expect(
            validateBodyMeasurement({ weight: 75 })
        ).toMatchObject({ weight: 75 });

    });


    it("should accept valid body measurements", () => {

        expect(
            validateBodyMeasurement(validMeasurement)
        ).toMatchObject(validMeasurement);

    });


    it("should trim measurement notes", () => {

        const result = validateBodyMeasurement({
            ...validMeasurement,
            notes: "  Morning measurement  "
        });

        expect(result.notes).toBe("Morning measurement");

    });


    it("should accept partial measurement updates", () => {

        const result = validateBodyMeasurement({
            waist: 31
        }, true);

        expect(result).toMatchObject({
            waist: 31
        });

    });


    it("should ignore unknown fields", () => {

        const result = validateBodyMeasurement({
            ...validMeasurement,
            unknownField: "unexpected"
        });

        expect(result).not.toHaveProperty("unknownField");

    });


    // ==========================================
    // BOUNDARY TESTING
    // ==========================================

    it.each([0, 100])(
        "should accept body fat percentage %s",
        (bodyFatPercentage) => {

            expect(
                validateBodyMeasurement({
                    weight: 75,
                    bodyFatPercentage
                }).bodyFatPercentage
            ).toBe(bodyFatPercentage);

        }
    );


    // ==========================================
    // INVALID REQUEST BODY
    // ==========================================

    it.each([
        null,
        [],
        "invalid"
    ])("should reject invalid request body %s", (body) => {

        expect(() => validateBodyMeasurement(body))
            .toThrow();

    });


    it("requires a numeric measurement and permits independent waist entries", () => {
        expect(validateBodyMeasurement({waist:32})).toEqual({waist:32});
        expect(()=>validateBodyMeasurement({notes:"only notes"})).toThrow("A measurement is required");
        expect(()=>validateBodyMeasurement({})).toThrow("A measurement is required");
    });


    // ==========================================
    // INVALID WEIGHT
    // ==========================================

    it.each([
        0,
        -75,
        NaN,
        Infinity,
        "75"
    ])("should reject invalid weight %s", (weight) => {

        expect(() => validateBodyMeasurement({
            weight
        })).toThrow();

    });


    // ==========================================
    // INVALID OPTIONAL MEASUREMENTS
    // ==========================================

    it.each([
        { waist: -32 },
        { neck: 0 },
        { chest: Infinity },
        { arms: "14" }
    ])("should reject invalid measurement %j", (measurement) => {

        expect(() => validateBodyMeasurement({
            ...validMeasurement,
            ...measurement
        })).toThrow();

    });


    // ==========================================
    // INVALID BODY FAT PERCENTAGE
    // ==========================================

    it.each([-1, 101])(
        "should reject out-of-range body fat percentage %s",
        (bodyFatPercentage) => {

            expect(() => validateBodyMeasurement({
                ...validMeasurement,
                bodyFatPercentage
            })).toThrow("Invalid body fat percentage");

        }
    );


    it.each([NaN, Infinity])(
        "should reject non-finite body fat percentage %s",
        (bodyFatPercentage) => {

            expect(() => validateBodyMeasurement({
                ...validMeasurement,
                bodyFatPercentage
            })).toThrow("Invalid bodyFatPercentage");

        }
    );


    // ==========================================
    // INVALID DATE
    // ==========================================

    it.each([
        "invalid-date",
        12345
    ])("should reject invalid date %s", (date) => {

        expect(() => validateBodyMeasurement({
            ...validMeasurement,
            date
        })).toThrow("Invalid measurement date");

    });


    // ==========================================
    // INVALID NOTES
    // ==========================================

    it("should reject non-string notes", () => {

        expect(() => validateBodyMeasurement({
            ...validMeasurement,
            notes: 123
        })).toThrow("Invalid measurement notes");

    });


    // ==========================================
    // INVALID UPDATE
    // ==========================================

    it("should reject empty updates", () => {

        expect(() => validateBodyMeasurement(
            {},
            true
        )).toThrow("Invalid empty measurement update");

    });


    it("should reject updates containing only unknown fields", () => {

        expect(() => validateBodyMeasurement({
            unknownField: "invalid"
        }, true)).toThrow("Invalid empty measurement update");

    });

});