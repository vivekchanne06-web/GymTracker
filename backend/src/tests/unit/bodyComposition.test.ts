import { describe, it, expect } from "vitest";

import { Gender } from "../../types/profile.types.ts";

import {
    calculateBMI,
    calculateBodyFat,
    calculateFatMass,
    calculateLeanBodyMass,
    calculateWaistToHeightRatio
} from "../../utils/bodyComposition.ts";


// ==========================================
// BMI CALCULATION
// ==========================================

describe("BMI Calculation", () => {

    it.each([
        [75, 175, 24.49],
        [50, 175, 16.33],
        [85, 175, 27.76],
        [100, 175, 32.65],
        [70, 160, 27.34]
    ])(
        "BMI for %s kg and %s cm should be %s",
        (weight, height, expected) => {

            expect(calculateBMI(weight, height))
                .toBe(expected);
        }
    );


    it.each([
        [-75, 175],
        [0, 175],
        [75, 0],
        [75, -175],
        [NaN, 175],
        [75, Infinity]
    ])(
        "should reject invalid BMI inputs: %s kg, %s cm",
        (weight, height) => {

            expect(() => calculateBMI(weight, height))
                .toThrow();
        }
    );

});


// ==========================================
// BODY FAT CALCULATION
// ==========================================

describe("Body Fat Calculation", () => {

    it("should calculate male body fat percentage", () => {

        const result = calculateBodyFat(
            Gender.MALE,
            175,
            32,
            14
        );

        expect(result).toBe(15.98);
    });


    it("should calculate female body fat percentage", () => {

        const result = calculateBodyFat(
            Gender.FEMALE,
            165,
            30,
            13,
            38
        );

        expect(result).toBe(28.58);
    });


    it("should reject missing female hip measurement", () => {

        const result = calculateBodyFat(
            Gender.FEMALE,
            165,
            30,
            13
        );

        expect(result).toBeUndefined();
    });

    it("should reject missing gender", () => {

        expect(
            calculateBodyFat(undefined, 175, 32, 14)
        ).toBeUndefined();
    });


    it("should reject waist smaller than neck", () => {

        expect(
            calculateBodyFat(Gender.MALE, 175, 12, 14)
        ).toBeUndefined();
    });


    it("should reject waist equal to neck", () => {

        expect(
            calculateBodyFat(Gender.MALE, 175, 14, 14)
        ).toBeUndefined();
    });


    it.each([
        [0, 32, 14],
        [-175, 32, 14],
        [175, 0, 14],
        [175, -32, 14],
        [175, 32, 0],
        [175, 32, -14],
        [NaN, 32, 14],
        [175, Infinity, 14]
    ])(
        "should reject invalid measurements: %s, %s, %s",
        (height, waist, neck) => {

            expect(
                calculateBodyFat(
                    Gender.MALE,
                    height,
                    waist,
                    neck
                )
            ).toBeUndefined();
        }
    );

});


// ==========================================
// FAT MASS
// ==========================================

describe("Fat Mass Calculation", () => {

    it.each([
        [75, 20, 15],
        [80, 25, 20],
        [70, 15, 10.5],
        [75, 0, 0],
        [75, 100, 75]
    ])(
        "fat mass for %s kg at %s percent should be %s kg",
        (weight, bodyFat, expected) => {

            expect(calculateFatMass(weight, bodyFat))
                .toBe(expected);
        }
    );

});


// ==========================================
// LEAN BODY MASS
// ==========================================

describe("Lean Body Mass Calculation", () => {

    it.each([
        [75, 20, 60],
        [80, 25, 60],
        [70, 15, 59.5],
        [75, 0, 75],
        [75, 100, 0]
    ])(
        "lean mass for %s kg at %s percent should be %s kg",
        (weight, bodyFat, expected) => {

            expect(calculateLeanBodyMass(weight, bodyFat))
                .toBe(expected);
        }
    );


    it("fat mass and lean mass should equal total weight", () => {

        const weight = 75;
        const bodyFat = 20;

        const fatMass = calculateFatMass(weight, bodyFat);

        const leanMass = calculateLeanBodyMass(
            weight,
            bodyFat
        );

        expect(fatMass + leanMass)
            .toBeCloseTo(weight, 2);
    });

});


// ==========================================
// WAIST TO HEIGHT RATIO
// ==========================================

describe("Waist to Height Ratio", () => {

    it.each([
        [32, 175, 0.464],
        [30, 170, 0.448],
        [40, 180, 0.564]
    ])(
        "waist of %s inches and height of %s cm should return %s",
        (waist, height, expected) => {

            expect(calculateWaistToHeightRatio(waist, height))
                .toBe(expected);
        }
    );

});

// ==========================================
// BODY MASS INPUT VALIDATION
// ==========================================

describe("Body Mass Input Validation", () => {

    const invalidInputs = [
        [-75, 20],
        [0, 20],
        [NaN, 20],
        [Infinity, 20],
        [75, -5],
        [75, 101],
        [75, NaN],
        [75, Infinity]
    ];

    it.each(invalidInputs)(
        "fat mass should reject weight %s and body fat %s",
        (weight, bodyFat) => {

            expect(() => calculateFatMass(weight, bodyFat))
                .toThrow();
        }
    );


    it.each(invalidInputs)(
        "lean mass should reject weight %s and body fat %s",
        (weight, bodyFat) => {

            expect(() => calculateLeanBodyMass(weight, bodyFat))
                .toThrow();
        }
    );

});


// ==========================================
// WAIST TO HEIGHT RATIO INPUT VALIDATION
// ==========================================

describe("Waist to Height Ratio Input Validation", () => {

    it.each([
        [0, 175],
        [-32, 175],
        [NaN, 175],
        [Infinity, 175],
        [32, 0],
        [32, -175],
        [32, NaN],
        [32, Infinity]
    ])(
        "should reject waist %s and height %s",
        (waist, height) => {

            expect(() => calculateWaistToHeightRatio(waist, height))
                .toThrow();
        }
    );

});