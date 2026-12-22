import {
    CardioType,
    CardioIntensity
} from "../types/workoutPlan.types.ts";

import {
    CalorieSource,
    type ICardioSession
} from "../types/workoutSession.types.ts";

export const cardioNumericMetrics = ["speed", "incline", "resistance", "distance", "calories"] as const;

export function validateCalorieReport(
    calories: number | undefined, source: unknown
): asserts source is CalorieSource | undefined {
    if (source !== undefined && source !== CalorieSource.USER && source !== CalorieSource.EQUIPMENT) {
        throw new Error("Invalid calorie source");
    }
    if (source !== undefined && calories === undefined) {
        throw new Error("Reported calories are required");
    }
}

export const validateCardio = (cardio: ICardioSession): void => {

    if (!Object.values(CardioType).includes(cardio.type)) {
        throw new Error("Invalid cardio type");
    }

    if (!Object.values(CardioIntensity).includes(cardio.intensity)) {
        throw new Error("Invalid cardio intensity");
    }

    if (
        !Number.isFinite(cardio.durationMinutes) ||
        cardio.durationMinutes < 1 / 60
    ) {
        throw new Error("Invalid cardio duration");
    }

    for (const name of cardioNumericMetrics) {
        const value = cardio[name];
        if (
            value !== undefined &&
            (!Number.isFinite(value) || value < 0)
        ) {
            throw new Error(`Invalid cardio ${name}`);
        }
    }
    validateCalorieReport(cardio.calories, cardio.calorieSource);
};
