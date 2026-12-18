import type { RequestHandler } from "express";

import {
    updateWorkoutSet,
    addWorkoutSet,
    removeWorkoutSet
} from "../../services/workoutSession.service.ts";


// Update weight, repetitions, duration and completion status
export const updateWorkoutSetController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const exerciseIndex = Number(req.params.exerciseIndex);
    const setNumber = Number(req.params.setNumber);

    const {
        weight,
        reps,
        durationSeconds,
        distance,
        resistance,
        completed
    } = req.body ?? {};

    const session = await updateWorkoutSet(
        req.auth!.userId,
        sessionId,
        exerciseIndex,
        setNumber,
        {
            weight,
            reps,
            durationSeconds,
            distance,
            resistance,
            completed
        }
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Add an extra workout set
export const addWorkoutSetController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const exerciseIndex = Number(req.params.exerciseIndex);

    const session = await addWorkoutSet(
        req.auth!.userId,
        sessionId,
        exerciseIndex
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Remove a workout set
export const removeWorkoutSetController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const exerciseIndex = Number(req.params.exerciseIndex);
    const setNumber = Number(req.params.setNumber);

    const session = await removeWorkoutSet(
        req.auth!.userId,
        sessionId,
        exerciseIndex,
        setNumber
    );

    res.status(200).json({
        success: true,
        data: session
    });
};