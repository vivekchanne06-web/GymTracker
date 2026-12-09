import BodyMeasurement from "../models/bodyMeasurement.model.ts";

import type {
    IBodyMeasurement
} from "../types/bodyMeasurement.types.ts";


type BodyMeasurementInput = Omit<
    IBodyMeasurement,
    "date"
> & {
    date?: Date | string;
};


// Record a new body measurement
export const addBodyMeasurement = async (
    data: BodyMeasurementInput
) => {
    const date = data.date
        ? new Date(data.date)
        : new Date();

    if (Number.isNaN(date.getTime())) {
        throw new Error("Invalid measurement date");
    }

    const measurement = await BodyMeasurement.create({
        ...data,
        date
    });

    return measurement.toObject();
};


// Get the latest body measurement
export const getLatestBodyMeasurement = async () => {
    return await BodyMeasurement.findOne()
        .sort({ date: -1, _id: -1 })
        .lean();
};


// Get complete body measurement history
export const getBodyMeasurementHistory = async () => {
    return await BodyMeasurement.find()
        .sort({ date: -1, _id: -1 })
        .lean();
};


// Get an individual body measurement
export const getBodyMeasurementById = async (
    measurementId: string
) => {
    const measurement = await BodyMeasurement.findById(
        measurementId
    ).lean();

    if (!measurement) {
        throw new Error("Body measurement not found");
    }

    return measurement;
};


// Update an existing body measurement
export const updateBodyMeasurement = async (
    measurementId: string,
    data: Partial<BodyMeasurementInput>
) => {
    const measurement = await BodyMeasurement.findById(
        measurementId
    );

    if (!measurement) {
        throw new Error("Body measurement not found");
    }

    measurement.set(data);

    await measurement.save();

    return measurement.toObject();
};


// Delete an incorrect body measurement
export const deleteBodyMeasurement = async (
    measurementId: string
) => {
    const measurement = await BodyMeasurement.findByIdAndDelete(
        measurementId
    );

    if (!measurement) {
        throw new Error("Body measurement not found");
    }

    return {
        message: "Body measurement deleted successfully"
    };
};