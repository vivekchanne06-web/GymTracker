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
    res,
    next
) => {
    try {
        const session = await getActiveWorkout();

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Start or resume workout
export const startWorkoutController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const session = await startWorkout();

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Skip today's workout
export const skipTodayWorkoutController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const reason = req.body?.reason;

        if (reason !== undefined && typeof reason !== "string") {
            throw new Error("Invalid skip reason");
        }

        const session = await skipTodayWorkout(reason);

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Cancel active workout
export const cancelWorkoutController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);

        const session = await cancelWorkout(sessionId);

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Complete active workout
export const finishWorkoutController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const notes = req.body?.notes;

        if (notes !== undefined && typeof notes !== "string") {
            throw new Error("Invalid workout notes");
        }

        const session = await finishWorkout(
            sessionId,
            notes
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};