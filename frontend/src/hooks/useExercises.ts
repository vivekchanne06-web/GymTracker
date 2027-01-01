import { useEffect, useState } from "react";

import {
    getAllExercises
} from "../services/exercise.service";

import {
    getErrorMessage
} from "../utils/apiError";

import type {
    IExercise,
    ExerciseFilters
} from "../types/exercise.types";


export const useExercises = () => {

    // ==================== STATE ====================

    const [exercises, setExercises] =
        useState<IExercise[]>([]);

    const [filters, setFilters] =
        useState<ExerciseFilters>({});

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH EXERCISES ====================

    useEffect(() => {

        let ignore = false;

        const fetchExercises = async () => {

            try {

                const data = await getAllExercises(filters);

                if (!ignore) {
                    setExercises(data);
                    setError(null);
                }

            } catch (error) {

                if (!ignore) {
                    setError(getErrorMessage(error));
                }

            } finally {

                if (!ignore) {
                    setLoading(false);
                }

            }

        };


        // Debounce filter changes
        const timeout = setTimeout(() => {

            void fetchExercises();

        }, filters.search ? 200 : 0);


        return () => {

            ignore = true;

            clearTimeout(timeout);

        };

    }, [filters, refreshCount]);


    // ==================== UPDATE FILTERS ====================

    const updateFilters = (
        newFilters: Partial<ExerciseFilters>
    ) => {

        setLoading(true);
        setError(null);

        setFilters(previous => ({
            ...previous,
            ...newFilters
        }));

    };


    // ==================== RESET FILTERS ====================

    const resetFilters = () => {

        setLoading(true);
        setError(null);

        setFilters({});

    };


    // ==================== REFRESH ====================

    const refresh = () => {

        setLoading(true);
        setError(null);

        setRefreshCount(previous => previous + 1);

    };


    // ==================== RETURN ====================

    return {
        exercises,
        filters,
        loading,
        error,
        updateFilters,
        resetFilters,
        refresh
    };

};