import type { RequestHandler } from "express";

import {
    getActiveWorkout,
    startWorkout,
    skipTodayWorkout,
    cancelWorkout,
    finishWorkout
} from "../../services/workoutSession.service.ts";


// Get currently active workout
export const getActiveWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const session = await getActiveWorkout(req.auth!.userId);

    res.status(200).json({
        success: true,
        data: session
    });
};


// Start or resume workout
export const startWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const session = await startWorkout(req.auth!.userId);

    res.status(200).json({
        success: true,
        data: session
    });
};


// Skip today's workout
export const skipTodayWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const reason = req.body?.reason;

    if (reason !== undefined && typeof reason !== "string") {
        throw new Error("Invalid skip reason");
    }

    const session = await skipTodayWorkout(
        req.auth!.userId,
        reason
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Cancel active workout
export const cancelWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);

    const session = await cancelWorkout(
        req.auth!.userId,
        sessionId
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Complete active workout
export const finishWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const notes = req.body?.notes;

    if (notes !== undefined && typeof notes !== "string") {
        throw new Error("Invalid workout notes");
    }

    const session = await finishWorkout(
        req.auth!.userId,
        sessionId,
        notes
    );

    res.status(200).json({
        success: true,
        data: session
    });
};