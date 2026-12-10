import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IWorkoutPlan,
    INextWorkoutPlan
} from "../types/workoutPlan.types";


// Get all workout plans
export const getAllWorkoutPlans = async (
): Promise<IWorkoutPlan[]> => {

    const response = await api.get<
        ApiResponse<IWorkoutPlan[]>
    >("/workout-plans");

    return response.data.data;
};


// Get the next workout plan with exercise details
export const getNextWorkoutPlan = async (
): Promise<INextWorkoutPlan> => {

    const response = await api.get<
        ApiResponse<INextWorkoutPlan>
    >("/workout-plans/next");

    return response.data.data;
};