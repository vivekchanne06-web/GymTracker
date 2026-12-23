import { getProfile } from "./profile.service.ts";

import BodyMeasurement from "../models/bodyMeasurement.model.ts";

import {
    calculateBMI,
    calculateBodyFat,
    calculateFatMass,
    calculateLeanBodyMass,
    calculateWaistToHeightRatio
} from "../utils/bodyComposition.ts";


// Calculate current body composition
export const getBodyComposition = async (userId: string, knownProfile?:Awaited<ReturnType<typeof getProfile>>) => {

    // Fetch profile and latest measurement concurrently
    const [profile, measurement] = await Promise.all([
        knownProfile === undefined ? getProfile(userId) : knownProfile,
        BodyMeasurement.findOne({userId,weight:{$gt:0}}).sort({date:-1,_id:-1}).lean()
    ]);

    if (!profile?.height || !measurement?.weight) {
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
        bodyFatSource: bodyFatPercentage == null ? "unavailable" : measurement.bodyFatPercentage == null ? "estimated" : "user-reported",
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