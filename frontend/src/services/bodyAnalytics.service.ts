import api from "../api/axios";

import type { ApiResponse } from "../types/api.types";

import type { IBodyComposition, IBodyMeasurementProgress } from "../types/bodyAnalytics.types";

// Get current body composition
export const getBodyComposition = async (signal?: AbortSignal): Promise<IBodyComposition | null> => {
    const response = await api.get<ApiResponse<IBodyComposition | null>>("/body-analytics/composition", {
        signal,
    });

    return response.data.data;
};

// Get historical body measurement progress
export const getBodyMeasurementProgress = async (
    signal?: AbortSignal,
): Promise<IBodyMeasurementProgress | null> => {
    const response = await api.get<ApiResponse<IBodyMeasurementProgress | null>>("/body-analytics/progress", {
        signal,
    });

    return response.data.data;
};
