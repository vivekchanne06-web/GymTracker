import type { RequestHandler } from "express";

import {
    getBodyComposition
} from "../services/bodyComposition.service.ts";

import {
    getBodyMeasurementProgress
} from "../services/bodyMeasurementProgress.service.ts";


// Get current body composition
export const getBodyCompositionController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const composition = await getBodyComposition();

        res.status(200).json({
            success: true,
            data: composition
        });

    } catch (error) {
        next(error);
    }
};


// Get historical body measurement progress
export const getBodyMeasurementProgressController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const progress = await getBodyMeasurementProgress();

        res.status(200).json({
            success: true,
            data: progress
        });

    } catch (error) {
        next(error);
    }
};