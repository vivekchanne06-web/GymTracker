import type { RequestHandler } from "express";

import {
    addBodyMeasurement,
    getLatestBodyMeasurement,
    getBodyMeasurementHistory,
    getBodyMeasurementById,
    updateBodyMeasurement,
    deleteBodyMeasurement
} from "../services/bodyMeasurement.service.ts";

import {
    validateBodyMeasurement
} from "../validators/bodyMeasurement.validator.ts";


// Record a new body measurement
export const addBodyMeasurementController: RequestHandler = async (
    req,
    res
) => {
    const data = validateBodyMeasurement(req.body);

    const measurement = await addBodyMeasurement(req.auth!.userId,data);

    res.status(201).json({
        success: true,
        data: measurement
    });
};


// Get latest body measurement
export const getLatestBodyMeasurementController: RequestHandler = async (
    req,
    res
) => {
    const measurement = await getLatestBodyMeasurement(
        req.auth!.userId
    );

    res.status(200).json({
        success: true,
        data: measurement
    });
};


// Get complete measurement history
export const getBodyMeasurementHistoryController: RequestHandler = async (
    req,
    res
) => {
    const history = await getBodyMeasurementHistory(req.auth!.userId,req.query);
    res.status(200).json({
        success: true,
        nextCursor:history.nextCursor,
        data: history.entries
    });
};


// Get individual measurement
export const getBodyMeasurementByIdController: RequestHandler = async (
    req,
    res
) => {
    const measurementId = String(req.params.measurementId);

    const measurement = await getBodyMeasurementById(
        req.auth!.userId,
        measurementId
    );

    res.status(200).json({
        success: true,
        data: measurement
    });
};


// Update an existing measurement
export const updateBodyMeasurementController: RequestHandler = async (
    req,
    res
) => {
    const measurementId = String(req.params.measurementId);

    const data = validateBodyMeasurement(req.body, true);

    const measurement = await updateBodyMeasurement(
        req.auth!.userId,
        measurementId,
        data
    );

    res.status(200).json({
        success: true,
        data: measurement
    });
};


// Delete an incorrect measurement
export const deleteBodyMeasurementController: RequestHandler = async (
    req,
    res
) => {
    const measurementId = String(req.params.measurementId);

    const result = await deleteBodyMeasurement(
        req.auth!.userId,
        measurementId
    );

    res.status(200).json({
        success: true,
        ...result
    });
};