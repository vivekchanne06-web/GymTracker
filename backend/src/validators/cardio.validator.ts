import {
    CardioType,
    CardioIntensity
} from "../types/workoutPlan.types.ts";

import type {
    ICardioSession
} from "../types/workoutSession.types.ts";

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

    const parameters = {
        speed: cardio.speed,
        incline: cardio.incline,
        resistance: cardio.resistance,
        distance: cardio.distance
    };

    for (const [name, value] of Object.entries(parameters)) {
        if (
            value !== undefined &&
            (!Number.isFinite(value) || value < 0)
        ) {
            throw new Error(`Invalid cardio ${name}`);
        }
    }
};