import { journal, owner } from "../offline/store";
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

    const pending=await journal(owner,j=>Object.values(j.pending).filter(w=>!filters.status || w.status===filters.status)).catch(()=>[]);
    const history=await api.get<ApiResponse<IWorkoutHistory>>("/workout-history",{params:filters})
        .then(r=>r.data.data).catch(e=>{
            if (!pending.length || e.response) throw e;
            return {workouts:[] as IWorkoutHistory["workouts"],pagination:{total:0,page:1,limit:10,totalPages:1,hasNextPage:false,hasPreviousPage:false}};
        });
    if (filters.page===1) for (const workout of pending) {
        if (history.workouts.some(w=>w._id===workout._id)) continue;
        history.workouts.unshift(workout as IWorkoutHistory["workouts"][number]);
        history.pagination.total++;
    }
    return history;
};


// Get complete details of an individual workout
export const getWorkoutById = async (
    sessionId: string
): Promise<IWorkoutSession> => {

    const pending=await journal(owner,j=>j.pending[sessionId]).catch(()=>null);
    if (pending) return pending;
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