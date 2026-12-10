import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IBodyComposition,
    IBodyMeasurementProgress
} from "../types/bodyAnalytics.types";


// Get current body composition
export const getBodyComposition = async (
): Promise<IBodyComposition | null> => {

    const response = await api.get<
        ApiResponse<IBodyComposition | null>
    >("/body-analytics/composition");

    return response.data.data;
};


// Get historical body measurement progress
export const getBodyMeasurementProgress = async (
): Promise<IBodyMeasurementProgress | null> => {

    const response = await api.get<
        ApiResponse<IBodyMeasurementProgress | null>
    >("/body-analytics/progress");

    return response.data.data;
};