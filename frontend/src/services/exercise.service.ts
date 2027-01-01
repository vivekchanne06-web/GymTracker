import { cached, owner } from "../offline/store";
import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IExercise,
    ExerciseFilters
} from "../types/exercise.types";

import type {
    IPreviousExercisePerformance,
    IExerciseProgress
} from "../types/exercisePerformance.types";


// Get all exercises with optional filters
export const getAllExercises = async (
    filters: ExerciseFilters = {}
): Promise<IExercise[]> => {

    if (owner && !Object.keys(filters).length) {
        const saved = await cached<{ data: IExercise[]; pagination?: { total: number } }>(owner, "/exercises").catch(() => undefined);
        if (saved && Date.now() - saved.at < 300000 && saved.value.data.length === saved.value.pagination?.total)
            return saved.value.data;
    }
    const response = await api.get<
        ApiResponse<IExercise[]>
    >("/exercises", {
        params: filters
    });

    return response.data.data;
};


// Get individual exercise details
export const getExerciseBySlug = async (
    slug: string
): Promise<IExercise> => {

    const response = await api.get<
        ApiResponse<IExercise>
    >(`/exercises/${encodeURIComponent(slug)}`);

    return response.data.data;
};


// Get alternative exercises
export const getExerciseAlternatives = async (
    slug: string
): Promise<IExercise[]> => {

    const response = await api.get<
        ApiResponse<IExercise[]>
    >(`/exercises/${encodeURIComponent(slug)}/alternatives`);

    return response.data.data;
};


// Get previous exercise performance
export const getPreviousExercisePerformance = async (
    slug: string
): Promise<IPreviousExercisePerformance | null> => {

    const response = await api.get<
        ApiResponse<IPreviousExercisePerformance | null>
    >(`/exercises/${encodeURIComponent(slug)}/previous`);

    return response.data.data;
};


// Get exercise progress and personal records
export const getExerciseProgress = async (
    slug: string
): Promise<IExerciseProgress> => {

    const response = await api.get<
        ApiResponse<IExerciseProgress>
    >(`/exercises/${encodeURIComponent(slug)}/progress`);

    return response.data.data;
};