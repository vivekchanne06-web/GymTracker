import type { RequestHandler } from "express";

import {
    replaceExercise,
    addExercise,
    skipExercise,
    unskipExercise,
    removeExercise,
    reorderExercises
} from "../../services/workoutSession.service.ts";


// Replace an existing exercise
export const replaceExerciseController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);

        const { newExerciseSlug } = req.body ?? {};

        if (
            typeof newExerciseSlug !== "string" ||
            !newExerciseSlug.trim()
        ) {
            throw new Error("Invalid exercise slug");
        }

        const session = await replaceExercise(
            sessionId,
            exerciseIndex,
            newExerciseSlug
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Add an extra exercise
export const addExerciseController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);

        const {
            exerciseSlug,
            sets = 3,
            perSide = false
        } = req.body ?? {};

        if (
            typeof exerciseSlug !== "string" ||
            !exerciseSlug.trim()
        ) {
            throw new Error("Invalid exercise slug");
        }

        if (typeof perSide !== "boolean") {
            throw new Error("Invalid perSide value");
        }

        const session = await addExercise(
            sessionId,
            exerciseSlug,
            sets,
            perSide
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};


// Skip an exercise
export const skipExerciseController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);

        const session = await skipExercise(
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


// Restore a skipped exercise
export const unskipExerciseController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);

        const session = await unskipExercise(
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


// Remove an extra exercise
export const removeExerciseController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);
        const exerciseIndex = Number(req.params.exerciseIndex);

        const session = await removeExercise(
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


// Change exercise sequence
export const reorderExercisesController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const sessionId = String(req.params.sessionId);

        const { fromIndex, toIndex } = req.body ?? {};

        const session = await reorderExercises(
            sessionId,
            fromIndex,
            toIndex
        );

        res.status(200).json({
            success: true,
            data: session
        });

    } catch (error) {
        next(error);
    }
};