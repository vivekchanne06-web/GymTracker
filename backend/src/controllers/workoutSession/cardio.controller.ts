import type { RequestHandler } from "express";

import {
    addCardio,
    updateCardio,
    removeCardio
} from "../../services/workoutSession.service.ts";


// Add a new cardio segment
export const addCardioController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);

    const {
        type,
        intensity,
        durationMinutes,
        speed,
        incline,
        resistance,
        distance,
        notes
    } = req.body ?? {};

    if (notes !== undefined && typeof notes !== "string") {
        throw new Error("Invalid cardio notes");
    }

    const session = await addCardio(
        req.auth!.userId,
        sessionId,
        {
            type,
            intensity,
            durationMinutes,
            speed,
            incline,
            resistance,
            distance,
            notes
        }
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Update an existing cardio segment
export const updateCardioController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const cardioIndex = Number(req.params.cardioIndex);

    const {
        type,
        intensity,
        durationMinutes,
        speed,
        incline,
        resistance,
        distance,
        notes
    } = req.body ?? {};

    if (notes !== undefined && typeof notes !== "string") {
        throw new Error("Invalid cardio notes");
    }

    const session = await updateCardio(
        req.auth!.userId,
        sessionId,
        cardioIndex,
        {
            type,
            intensity,
            durationMinutes,
            speed,
            incline,
            resistance,
            distance,
            notes
        }
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Remove a cardio segment
export const removeCardioController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const cardioIndex = Number(req.params.cardioIndex);

    const session = await removeCardio(
        req.auth!.userId,
        sessionId,
        cardioIndex
    );

    res.status(200).json({
        success: true,
        data: session
    });
};