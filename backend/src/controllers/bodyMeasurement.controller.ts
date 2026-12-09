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
    res,
    next
) => {
    try {
        const data = validateBodyMeasurement(req.body);

        const { weight, ...measurements } = data;

        if (weight === undefined) {
            throw new Error("Weight is required");
        }

        const measurement = await addBodyMeasurement({
            ...measurements,
            weight
        });

        res.status(201).json({
            success: true,
            data: measurement
        });

    } catch (error) {
        next(error);
    }
};


// Get latest body measurement
export const getLatestBodyMeasurementController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const measurement = await getLatestBodyMeasurement();

        res.status(200).json({
            success: true,
            data: measurement
        });

    } catch (error) {
        next(error);
    }
};


// Get complete measurement history
export const getBodyMeasurementHistoryController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const history = await getBodyMeasurementHistory();

        res.status(200).json({
            success: true,
            data: history
        });

    } catch (error) {
        next(error);
    }
};


// Get individual measurement
export const getBodyMeasurementByIdController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const measurementId = String(req.params.measurementId);

        const measurement = await getBodyMeasurementById(
            measurementId
        );

        res.status(200).json({
            success: true,
            data: measurement
        });

    } catch (error) {
        next(error);
    }
};


// Update an existing measurement
export const updateBodyMeasurementController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const measurementId = String(req.params.measurementId);

        const data = validateBodyMeasurement(req.body, true);

        const measurement = await updateBodyMeasurement(
            measurementId,
            data
        );

        res.status(200).json({
            success: true,
            data: measurement
        });

    } catch (error) {
        next(error);
    }
};


// Delete an incorrect measurement
export const deleteBodyMeasurementController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const measurementId = String(req.params.measurementId);

        const result = await deleteBodyMeasurement(measurementId);

        res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        next(error);
    }
};