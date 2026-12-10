import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IWorkoutSession
} from "../types/workoutSession.types";

import type {
    IWorkoutHistory,
    IWorkoutSummary,
    WorkoutHistoryFilters
} from "../types/workoutHistory.types";


// Get paginated workout history
export const getWorkoutHistory = async (
    filters: WorkoutHistoryFilters = {}
): Promise<IWorkoutHistory> => {

    const response = await api.get<
        ApiResponse<IWorkoutHistory>
    >("/workout-history", {
        params: filters
    });

    return response.data.data;
};


// Get complete details of an individual workout
export const getWorkoutById = async (
    sessionId: string
): Promise<IWorkoutSession> => {

    const response = await api.get<
        ApiResponse<IWorkoutSession>
    >(`/workout-history/${sessionId}`);

    return response.data.data;
};


// Get completed workout statistics
export const getWorkoutSummary = async (
    sessionId: string
): Promise<IWorkoutSummary> => {

    const response = await api.get<
        ApiResponse<IWorkoutSummary>
    >(`/workout-history/${sessionId}/summary`);

    return response.data.data;
};