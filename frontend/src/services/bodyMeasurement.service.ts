import api from "../api/axios";

import type {
    ApiResponse,
    ApiMessageResponse
} from "../types/api.types";

import type {
    IBodyMeasurement,
    CreateBodyMeasurementInput,
    UpdateBodyMeasurementInput
} from "../types/bodyMeasurement.types";


// Record a new body measurement
export const addBodyMeasurement = async (
    data: CreateBodyMeasurementInput
): Promise<IBodyMeasurement> => {

    const response = await api.post<
        ApiResponse<IBodyMeasurement>
    >("/body-measurements", data);

    return response.data.data;
};


// Get latest body measurement
export const getLatestBodyMeasurement = async (
): Promise<IBodyMeasurement | null> => {

    const response = await api.get<
        ApiResponse<IBodyMeasurement | null>
    >("/body-measurements/latest");

    return response.data.data;
};


// Get complete body measurement history
export const getBodyMeasurementHistory = async (
): Promise<IBodyMeasurement[]> => {

    const response = await api.get<
        ApiResponse<IBodyMeasurement[]>
    >("/body-measurements");

    return response.data.data;
};


// Get individual body measurement
export const getBodyMeasurementById = async (
    measurementId: string
): Promise<IBodyMeasurement> => {

    const response = await api.get<
        ApiResponse<IBodyMeasurement>
    >(`/body-measurements/${measurementId}`);

    return response.data.data;
};


// Update existing body measurement
export const updateBodyMeasurement = async (
    measurementId: string,
    data: UpdateBodyMeasurementInput
): Promise<IBodyMeasurement> => {

    const response = await api.patch<
        ApiResponse<IBodyMeasurement>
    >(
        `/body-measurements/${measurementId}`,
        data
    );

    return response.data.data;
};


// Delete an incorrect body measurement
export const deleteBodyMeasurement = async (
    measurementId: string
): Promise<string> => {

    const response = await api.delete<
        ApiMessageResponse
    >(`/body-measurements/${measurementId}`);

    return response.data.message;
};