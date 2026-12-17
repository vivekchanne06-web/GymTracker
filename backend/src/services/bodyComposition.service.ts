import { getProfile } from "./profile.service.ts";

import {
    getLatestBodyMeasurement
} from "./bodyMeasurement.service.ts";

import {
    calculateBMI,
    calculateBodyFat,
    calculateFatMass,
    calculateLeanBodyMass,
    calculateWaistToHeightRatio
} from "../utils/bodyComposition.ts";


// Calculate current body composition
export const getBodyComposition = async (userId: string) => {

    // Fetch profile and latest measurement concurrently
    const [profile, measurement] = await Promise.all([
        getProfile(userId),
        getLatestBodyMeasurement(userId)
    ]);

    if (!profile?.height || !measurement) {
        return null;
    }

    const { height, gender, targetWeight, targetWaist } = profile;

    const {
        weight,
        waist,
        neck,
        hip
    } = measurement;

    // Calculate BMI
    const bmi = calculateBMI(weight, height);

    // Use manually recorded body fat if available
    let bodyFatPercentage = measurement.bodyFatPercentage;

    // Otherwise, estimate body fat using measurements
    if (
        bodyFatPercentage === undefined &&
        waist !== undefined &&
        neck !== undefined
    ) {
        bodyFatPercentage = calculateBodyFat(
            gender,
            height,
            waist,
            neck,
            hip
        );
    }

    // Reject invalid body fat estimates
    if (
        bodyFatPercentage !== undefined &&
        (
            !Number.isFinite(bodyFatPercentage) ||
            bodyFatPercentage <= 0 ||
            bodyFatPercentage >= 100
        )
    ) {
        bodyFatPercentage = undefined;
    }

    // Calculate fat mass
    const fatMass = bodyFatPercentage !== undefined
        ? calculateFatMass(weight, bodyFatPercentage)
        : null;

    // Calculate lean body mass
    const leanBodyMass = bodyFatPercentage !== undefined
        ? calculateLeanBodyMass(weight, bodyFatPercentage)
        : null;

    // Calculate waist-to-height ratio
    const waistToHeightRatio = waist !== undefined
        ? calculateWaistToHeightRatio(waist, height)
        : null;

    // Calculate difference from target weight
    const weightDifference = targetWeight !== undefined
        ? Number((weight - targetWeight).toFixed(2))
        : null;

    // Calculate difference from target waist
    const waistDifference =
        waist !== undefined && targetWaist !== undefined
            ? Number((waist - targetWaist).toFixed(2))
            : null;

    return {
        date: measurement.date,

        height,
        weight,
        waist,

        bmi,
        bodyFatPercentage: bodyFatPercentage ?? null,
        fatMass,
        leanBodyMass,
        waistToHeightRatio,

        targets: {
            targetWeight: targetWeight ?? null,
            targetWaist: targetWaist ?? null,
            weightDifference,
            waistDifference
        }
    };
};