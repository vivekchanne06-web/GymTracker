import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IWorkoutSession,
    SkipWorkoutInput,
    FinishWorkoutInput,
    AddExerciseInput,
    ReplaceExerciseInput,
    ReorderExercisesInput,
    UpdateWorkoutSetInput,
    AddCardioInput,
    UpdateCardioInput
} from "../types/workoutSession.types";


// ==========================================
// WORKOUT LIFECYCLE
// ==========================================


// Get currently active workout
export const getActiveWorkout = async (
): Promise<IWorkoutSession | null> => {

    const response = await api.get<
        ApiResponse<IWorkoutSession | null>
    >("/workouts/active");

    return response.data.data;
};


// Start or resume workout
export const startWorkout = async (
): Promise<IWorkoutSession> => {

    const response = await api.post<
        ApiResponse<IWorkoutSession>
    >("/workouts/start");

    return response.data.data;
};


// Skip today's workout
export const skipTodayWorkout = async (
    data: SkipWorkoutInput = {}
): Promise<IWorkoutSession> => {

    const response = await api.post<
        ApiResponse<IWorkoutSession>
    >("/workouts/skip", data);

    return response.data.data;
};


// Cancel active workout
export const cancelWorkout = async (
    sessionId: string
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/cancel`);

    return response.data.data;
};


// Finish active workout
export const finishWorkout = async (
    sessionId: string,
    data: FinishWorkoutInput = {}
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/finish`, data);

    return response.data.data;
};



// ==========================================
// EXERCISE MANAGEMENT
// ==========================================


// Add an extra exercise
export const addExercise = async (
    sessionId: string,
    data: AddExerciseInput
): Promise<IWorkoutSession> => {

    const response = await api.post<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises`, data);

    return response.data.data;
};


// Reorder exercises
export const reorderExercises = async (
    sessionId: string,
    data: ReorderExercisesInput
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises/reorder`, data);

    return response.data.data;
};


// Replace an exercise
export const replaceExercise = async (
    sessionId: string,
    exerciseIndex: number,
    data: ReplaceExerciseInput
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(
        `/workouts/${sessionId}/exercises/${exerciseIndex}/replace`,
        data
    );

    return response.data.data;
};


// Skip an exercise
export const skipExercise = async (
    sessionId: string,
    exerciseIndex: number
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises/${exerciseIndex}/skip`);

    return response.data.data;
};


// Restore a skipped exercise
export const unskipExercise = async (
    sessionId: string,
    exerciseIndex: number
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises/${exerciseIndex}/unskip`);

    return response.data.data;
};


// Remove an extra exercise
export const removeExercise = async (
    sessionId: string,
    exerciseIndex: number
): Promise<IWorkoutSession> => {

    const response = await api.delete<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises/${exerciseIndex}`);

    return response.data.data;
};



// ==========================================
// WORKOUT SET MANAGEMENT
// ==========================================


// Add an extra set
export const addWorkoutSet = async (
    sessionId: string,
    exerciseIndex: number
): Promise<IWorkoutSession> => {

    const response = await api.post<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises/${exerciseIndex}/sets`);

    return response.data.data;
};


// Update workout set
export const updateWorkoutSet = async (
    sessionId: string,
    exerciseIndex: number,
    setNumber: number,
    data: UpdateWorkoutSetInput
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(
        `/workouts/${sessionId}/exercises/${exerciseIndex}/sets/${setNumber}`,
        data
    );

    return response.data.data;
};


// Remove workout set
export const removeWorkoutSet = async (
    sessionId: string,
    exerciseIndex: number,
    setNumber: number
): Promise<IWorkoutSession> => {

    const response = await api.delete<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/exercises/${exerciseIndex}/sets/${setNumber}`);

    return response.data.data;
};



// ==========================================
// CARDIO MANAGEMENT
// ==========================================


// Add cardio segment
export const addCardio = async (
    sessionId: string,
    data: AddCardioInput
): Promise<IWorkoutSession> => {

    const response = await api.post<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/cardio`, data);

    return response.data.data;
};


// Update cardio segment
export const updateCardio = async (
    sessionId: string,
    cardioIndex: number,
    data: UpdateCardioInput
): Promise<IWorkoutSession> => {

    const response = await api.patch<
        ApiResponse<IWorkoutSession>
    >(
        `/workouts/${sessionId}/cardio/${cardioIndex}`,
        data
    );

    return response.data.data;
};


// Remove cardio segment
export const removeCardio = async (
    sessionId: string,
    cardioIndex: number
): Promise<IWorkoutSession> => {

    const response = await api.delete<
        ApiResponse<IWorkoutSession>
    >(`/workouts/${sessionId}/cardio/${cardioIndex}`);

    return response.data.data;
};