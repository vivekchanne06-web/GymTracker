import type { RequestHandler } from "express";

import {
    updateWorkoutSet,
    addWorkoutSet,
    removeWorkoutSet
} from "../../services/workoutSession.service.ts";


// Update weight, repetitions, duration and completion status
export const updateWorkoutSetController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);
        const setNumber = Number(req.params.setNumber);

        const {
            weight,
            reps,
            durationSeconds,
            completed
        } = req.body ?? {};

        const session = await updateWorkoutSet(
            sessionId,
            exerciseIndex,
            setNumber,
            {
                weight,
                reps,
                durationSeconds,
                completed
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


// Add an extra workout set
export const addWorkoutSetController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);

        const session = await addWorkoutSet(
            sessionId,
            exerciseIndex
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Remove a workout set
export const removeWorkoutSetController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);
        const setNumber = Number(req.params.setNumber);

        const session = await removeWorkoutSet(
            sessionId,
            exerciseIndex,
            setNumber
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};