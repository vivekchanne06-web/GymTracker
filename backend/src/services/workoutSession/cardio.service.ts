import type {
    ICardioSession
} from "../../types/workoutSession.types.ts";

import { validateCardio } from "../../validators/cardio.validator.ts";

import { getEditableSession } from "./session.helpers.ts";


// Add cardio segment
export const addCardio = async (
    userId: string,
    sessionId: string,
    data: ICardioSession
) => {
    const session = await getEditableSession(userId, sessionId);

    validateCardio(data);

    session.cardio.push(data);

    session.markModified("cardio");

    await session.save();

    return session.toObject();
};


// Update cardio segment
export const updateCardio = async (
    userId: string,
    sessionId: string,
    cardioIndex: number,
    data: Partial<ICardioSession>
) => {
    const session = await getEditableSession(userId, sessionId);

    if (!Number.isInteger(cardioIndex) || cardioIndex < 0) {
        throw new Error("Invalid cardio index");
    }

    const cardio = session.cardio[cardioIndex];

    if (!cardio) {
        throw new Error("Cardio session not found");
    }

    const {
        type = cardio.type,
        intensity = cardio.intensity,
        durationMinutes = cardio.durationMinutes,
        speed = cardio.speed,
        incline = cardio.incline,
        resistance = cardio.resistance,
        distance = cardio.distance,
        notes = cardio.notes
    } = data;

    const updatedCardio: ICardioSession = {
        type,
        intensity,
        durationMinutes,
        speed,
        incline,
        resistance,
        distance,
        notes
    };

    validateCardio(updatedCardio);

    Object.assign(cardio, updatedCardio);

    session.markModified("cardio");

    await session.save();

    return session.toObject();
};


// Remove cardio segment
export const removeCardio = async (
    userId: string,
    sessionId: string,
    cardioIndex: number
) => {
    const session = await getEditableSession(userId, sessionId);

    if (!Number.isInteger(cardioIndex) || cardioIndex < 0) {
        throw new Error("Invalid cardio index");
    }

    if (!session.cardio[cardioIndex]) {
        throw new Error("Cardio session not found");
    }

    session.cardio.splice(cardioIndex, 1);

    session.markModified("cardio");

    await session.save();

    return session.toObject();
};