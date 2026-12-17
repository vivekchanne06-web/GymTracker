import BodyMeasurement from "../models/bodyMeasurement.model.ts";

import { getProfile } from "./profile.service.ts";


// Get historical body measurement progress
export const getBodyMeasurementProgress = async (userId: string) => {

    const [measurements, profile] = await Promise.all([
        BodyMeasurement.find({ userId })
            .sort({ date: 1, _id: 1 })
            .lean(),

        getProfile(userId)
    ]);

    // No measurements recorded
    if (measurements.length === 0) {
        return null;
    }

    const first = measurements[0]!;
    const latest = measurements[measurements.length - 1]!;

    // Round calculated values
    const round = (value: number) =>
        Number(value.toFixed(2));

    // Calculate weight progress
    const weightLost = round(
        first.weight - latest.weight
    );

    const weightLossPercentage = round(
        (weightLost / first.weight) * 100
    );

    // Get records containing waist measurements
    const waistMeasurements = measurements.filter(
        measurement => measurement.waist !== undefined
    );

    const startingWaist = waistMeasurements[0]?.waist;

    const currentWaist =
        waistMeasurements[waistMeasurements.length - 1]?.waist;

    // Calculate waist reduction
    const waistLost =
        startingWaist !== undefined &&
        currentWaist !== undefined
            ? round(startingWaist - currentWaist)
            : null;

    // Calculate elapsed tracking days
    const elapsedDays =
        (latest.date.getTime() - first.date.getTime()) /
        86400000;

    const trackingDays = Math.floor(elapsedDays) + 1;

    // Calculate average weekly weight loss
    const averageWeeklyWeightLoss = elapsedDays >= 7
        ? round(weightLost / (elapsedDays / 7))
        : null;

    // Calculate target progress
    const targetWeight = profile?.targetWeight;
    const targetWaist = profile?.targetWaist;

    const remainingWeight =
        targetWeight !== undefined
            ? round(latest.weight - targetWeight)
            : null;

    const remainingWaist =
        targetWaist !== undefined &&
        currentWaist !== undefined
            ? round(currentWaist - targetWaist)
            : null;

    return {
        trackingStartedAt: first.date,
        latestMeasurementAt: latest.date,
        trackingDays,
        totalMeasurements: measurements.length,

        weight: {
            starting: first.weight,
            current: latest.weight,
            lowest: Math.min(
                ...measurements.map(item => item.weight)
            ),
            highest: Math.max(
                ...measurements.map(item => item.weight)
            ),

            lost: weightLost,
            lossPercentage: weightLossPercentage,
            averageWeeklyLoss: averageWeeklyWeightLoss,

            target: targetWeight ?? null,
            remaining: remainingWeight
        },

        waist: {
            starting: startingWaist ?? null,
            current: currentWaist ?? null,
            lost: waistLost,
            target: targetWaist ?? null,
            remaining: remainingWaist
        },

        // Historical measurements for frontend charts
        history: measurements.map(measurement => ({
            date: measurement.date,
            weight: measurement.weight,
            waist: measurement.waist,
            neck: measurement.neck,
            hip: measurement.hip,
            chest: measurement.chest,
            shoulders: measurement.shoulders,
            arms: measurement.arms,
            thighs: measurement.thighs,
            calves: measurement.calves,
            bodyFatPercentage: measurement.bodyFatPercentage
        }))
    };
};