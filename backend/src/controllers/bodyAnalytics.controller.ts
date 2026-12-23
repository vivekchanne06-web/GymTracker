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
    res
) => {
    const composition = await getBodyComposition(req.auth!.userId);

    res.status(200).json({
        success: true,
        data: composition
    });
};


// Get historical body measurement progress
export const getBodyMeasurementProgressController: RequestHandler = async (
    req,
    res
) => {
    const progress = await getBodyMeasurementProgress(req.auth!.userId,req.query);

    res.status(200).json({
        success: true,
        data: progress
    });
};