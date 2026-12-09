import type { RequestHandler } from "express";

import {
    getAllExercises,
    getExerciseBySlug,
    getExerciseAlternatives
} from "../services/exercise.service.ts";

import {
    getPreviousExercisePerformance,
    getExerciseProgress
} from "../services/exercisePerformance.service.ts";

import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType
} from "../types/exercise.types.ts";


// Get all exercises with optional filters
export const getAllExercisesController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const exercises = await getAllExercises({
            search: req.query.search as string | undefined,
            muscleGroup: req.query.muscleGroup as MuscleGroup | undefined,
            equipment: req.query.equipment as Equipment | undefined,
            exerciseType: req.query.exerciseType as ExerciseType | undefined,
            trackingType: req.query.trackingType as TrackingType | undefined
        });

        res.status(200).json({
            success: true,
            data: exercises
        });

    } catch (error) {
        next(error);
    }
};


// Get exercise by slug
export const getExerciseBySlugController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const slug = String(req.params.slug);

        const exercise = await getExerciseBySlug(slug);

        if (!exercise) {
            throw new Error("Exercise not found");
        }

        res.status(200).json({
            success: true,
            data: exercise
        });

    } catch (error) {
        next(error);
    }
};


// Get alternative exercises
export const getExerciseAlternativesController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const slug = String(req.params.slug);

        const alternatives = await getExerciseAlternatives(slug);

        if (alternatives === null) {
            throw new Error("Exercise not found");
        }

        res.status(200).json({
            success: true,
            data: alternatives
        });

    } catch (error) {
        next(error);
    }
};


// Get previous exercise performance
export const getPreviousExercisePerformanceController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const slug = String(req.params.slug);

        const performance = await getPreviousExercisePerformance(slug);

        res.status(200).json({
            success: true,
            data: performance
        });

    } catch (error) {
        next(error);
    }
};


// Get exercise progress and personal records
export const getExerciseProgressController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const slug = String(req.params.slug);

        const progress = await getExerciseProgress(slug);

        res.status(200).json({
            success: true,
            data: progress
        });

    } catch (error) {
        next(error);
    }
};