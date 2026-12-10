import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IDashboard
} from "../types/dashboard.types";


// Get complete dashboard information
export const getDashboard = async (
): Promise<IDashboard> => {

    const response = await api.get<
        ApiResponse<IDashboard>
    >("/dashboard");

    return response.data.data;
};