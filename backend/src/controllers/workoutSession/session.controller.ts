import type { RequestHandler } from "express";

import {
    getActiveWorkout,
    startWorkout,
    skipTodayWorkout,
    cancelWorkout,
    finishWorkout
} from "../../services/workoutSession.service.ts";

import {
    WorkoutSkipAction
} from "../../types/workoutSession.types.ts";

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
export const startWorkoutController: RequestHandler =async (req, res) => {
        const freestyle = req.body?.freestyle;

        if (
            freestyle !== undefined &&
            typeof freestyle !== "boolean"
        ) {
            throw new Error("Invalid freestyle option");
        }

        const session = await startWorkout(
            req.auth!.userId,
            freestyle === true
        );

        res.status(200).json({
            success: true,
            data: session
        });
};


// Skip today's workout
export const skipTodayWorkoutController: RequestHandler =async (req, res) => {
        const {
            reason,
            action = WorkoutSkipAction.SKIP,
            rescheduledTo,
            advanceRotation
        } = req.body ?? {};

        if (
            reason !== undefined &&
            typeof reason !== "string"
        ) {
            throw new Error("Invalid skip reason");
        }

        if (!Object.values(WorkoutSkipAction).includes(action)) {
            throw new Error("Invalid workout skip action");
        }

        if (
            advanceRotation !== undefined &&
            typeof advanceRotation !== "boolean"
        ) {
            throw new Error("Invalid rotation advancement");
        }

        const session = await skipTodayWorkout(
            req.auth!.userId,
            reason,
            action,
            rescheduledTo,
            advanceRotation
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