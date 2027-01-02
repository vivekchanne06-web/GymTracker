import type { RequestHandler } from "express";

import {
    getAllExercises,
    getExerciseBySlug,
    getExerciseAlternatives,
    createCustomExercise, updateCustomExercise, archiveCustomExercise
} from "../services/exercise.service.ts";

import {
    getPreviousExercisePerformance,
    getExerciseProgress
} from "../services/exercisePerformance.service.ts";

import {
    validateExerciseFilters
} from "../validators/exercise.validator.ts";


// Get all exercises with validated filters
export const getAllExercisesController: RequestHandler = async (
    req,
    res
) => {
    const filters = validateExerciseFilters(req.query);

    const result = await getAllExercises(req.auth!.userId, filters);

    res.status(200).json({
        success: true,
        ...result
    });
};


// Get exercise by slug
export const getExerciseBySlugController: RequestHandler = async (
    req,
    res
) => {
    const slug = String(req.params.slug);

    const exercise = await getExerciseBySlug(req.auth!.userId, slug, true);

    if (!exercise) {
        throw new Error("Exercise not found");
    }

    res.status(200).json({
        success: true,
        data: exercise
    });
};


// Get alternative exercises
export const getExerciseAlternativesController: RequestHandler = async (
    req,
    res
) => {
    const slug = String(req.params.slug);

    const alternatives = await getExerciseAlternatives(req.auth!.userId, slug);

    if (alternatives === null) {
        throw new Error("Exercise not found");
    }

    res.status(200).json({
        success: true,
        data: alternatives
    });
};


// Get previous exercise performance
export const getPreviousExercisePerformanceController: RequestHandler = async (
    req,
    res
) => {
    const slug = String(req.params.slug);

    if (/^custom-[a-f0-9]{24}$/i.test(slug) && !await getExerciseBySlug(req.auth!.userId, slug, true)) {
        throw new Error("Exercise not found");
    }

    const workingOnly = req.query.workingOnly;
    if (workingOnly !== undefined && workingOnly !== "true" && workingOnly !== "false") {
        throw new Error("Invalid working set filter");
    }
    const performance = await getPreviousExercisePerformance(req.auth!.userId, slug, workingOnly === "true");

    res.status(200).json({
        success: true,
        data: performance
    });
};


// Get exercise progress and personal records
export const getExerciseProgressController: RequestHandler = async (
    req,
    res
) => {
    const slug = String(req.params.slug);

    if (/^custom-[a-f0-9]{24}$/i.test(slug) && !await getExerciseBySlug(req.auth!.userId, slug, true)) {
        throw new Error("Exercise not found");
    }

    const progress = await getExerciseProgress(req.auth!.userId, slug,req.query);

    res.status(200).json({
        success: true,
        data: progress
    });
};

export const getCustomExercisesController: RequestHandler = async (req, res) => {
    const result = await getAllExercises(req.auth!.userId, validateExerciseFilters(req.query), true);
    res.status(200).json({ success: true, ...result });
};

export const createCustomExerciseController: RequestHandler = async (req, res) => {
    const data = await createCustomExercise(req.auth!.userId, req.body);
    res.status(201).json({ success: true, data });
};

export const updateCustomExerciseController: RequestHandler = async (req, res) => {
    const data = await updateCustomExercise(req.auth!.userId, String(req.params.id), req.body);
    res.status(200).json({ success: true, data });
};

export const archiveCustomExerciseController: RequestHandler = async (req, res) => {
    await archiveCustomExercise(req.auth!.userId, String(req.params.id));
    res.status(200).json({ success: true });
};
