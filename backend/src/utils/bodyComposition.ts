import { Gender } from "../types/profile.types.ts";

export const calculateBMI = (
    weight: number,
    height: number
): number => {
    if (!Number.isFinite(weight) || weight <= 0) {
        throw new Error("Weight must be a positive finite number");
    }

    if (!Number.isFinite(height) || height <= 0) {
        throw new Error("Height must be a positive finite number");
    }
    const heightInMeters = height / 100;

    return Number(
        (weight / heightInMeters ** 2).toFixed(2)
    );
};

export const calculateBodyFat = (
    gender: Gender | undefined,
    height: number,
    waist: number,
    neck: number,
    hip?: number
): number | undefined => {

    const heightInInches = height / 2.54;

    if (
        ![height, waist, neck].every(
            value => Number.isFinite(value) && value > 0
        )
    ) {
        return undefined;
    }

    let bodyFat: number;

    if (gender === Gender.MALE) {
        if (waist <= neck) return undefined;

        bodyFat =
            86.010 * Math.log10(waist - neck) -
            70.041 * Math.log10(heightInInches) +
            36.76;

    } else if (gender === Gender.FEMALE) {
        if (
            hip === undefined ||
            !Number.isFinite(hip) ||
            hip <= 0 ||
            waist + hip <= neck
        ) {
            return undefined;
        }

        bodyFat =
            163.205 * Math.log10(waist + hip - neck) -
            97.684 * Math.log10(heightInInches) -
            78.387;

    } else {
        return undefined;
    }

    if (bodyFat <= 0 || bodyFat >= 100) {
        return undefined;
    }

    return Number(bodyFat.toFixed(2));
};

// Validate common body mass calculation inputs
const validateBodyMassInputs = (
    weight: number,
    bodyFatPercentage: number
): void => {

    if (!Number.isFinite(weight) || weight <= 0) {
        throw new Error(
            "Weight must be a positive finite number"
        );
    }

    if (
        !Number.isFinite(bodyFatPercentage) ||
        bodyFatPercentage < 0 ||
        bodyFatPercentage > 100
    ) {
        throw new Error(
            "Body fat percentage must be between 0 and 100"
        );
    }
};

export const calculateFatMass = (
    weight: number,
    bodyFatPercentage: number
): number => {

    validateBodyMassInputs(weight, bodyFatPercentage);

    return Number(
        (weight * bodyFatPercentage / 100).toFixed(2)
    );
};

export const calculateLeanBodyMass = (
    weight: number,
    bodyFatPercentage: number
): number => {

    validateBodyMassInputs(weight, bodyFatPercentage);

    return Number(
        (weight - weight * bodyFatPercentage / 100).toFixed(2)
    );
};

export const calculateWaistToHeightRatio = (
    waist: number,
    height: number
): number => {

    if (!Number.isFinite(waist) || waist <= 0) {
        throw new Error(
            "Waist must be a positive finite number"
        );
    }

    if (!Number.isFinite(height) || height <= 0) {
        throw new Error(
            "Height must be a positive finite number"
        );
    }

    return Number(
        ((waist * 2.54) / height).toFixed(3)
    );
};