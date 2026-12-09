import type { RequestHandler } from "express";

import {
    addCardio,
    updateCardio,
    removeCardio
} from "../../services/workoutSession.service.ts";


// Add a new cardio segment
export const addCardioController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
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

        const session = await addCardio(sessionId, {
            type,
            intensity,
            durationMinutes,
            speed,
            incline,
            resistance,
            distance,
            notes
        });

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Update an existing cardio segment
export const updateCardioController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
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

    } catch (error) {
        next(error);
    }
};


// Remove a cardio segment
export const removeCardioController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const cardioIndex = Number(req.params.cardioIndex);

        const session = await removeCardio(
            sessionId,
            cardioIndex
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};