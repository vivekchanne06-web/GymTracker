import type {
    ICardioSession
} from "../../types/workoutSession.types.ts";

import { validateCardio } from "../../validators/cardio.validator.ts";

import { assertWorkoutVersion, getEditableSession } from "./session.helpers.ts";

type CardioUpdate = Omit<Partial<ICardioSession>, "calories" | "calorieSource"> & {
    calories?: number | null;
    calorieSource?: ICardioSession["calorieSource"] | null;
};

// Add cardio segment
export const addCardio = async (
    userId: string,
    sessionId: string,
    data: ICardioSession, version?: number
) => {
    const session = await getEditableSession(userId, sessionId);
    assertWorkoutVersion(session, version);
    if (session.cardio.length >= 100) throw new Error("Invalid workout cardio count");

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
    data: CardioUpdate, version?: number
) => {
    const session = await getEditableSession(userId, sessionId);
    assertWorkoutVersion(session, version);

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
        calories = cardio.calories,
        calorieSource = cardio.calorieSource,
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
        calories: calories ?? undefined,
        calorieSource: calorieSource ?? undefined,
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
    cardioIndex: number, version?: number
) => {
    const session = await getEditableSession(userId, sessionId);
    assertWorkoutVersion(session, version);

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
