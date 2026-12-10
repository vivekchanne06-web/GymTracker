import { useEffect, useState } from "react";

import {
    getWorkoutHistory
} from "../services/workoutHistory.service";

import {
    getErrorMessage
} from "../utils/apiError";

import {
    WorkoutStatus
} from "../types/workoutSession.types";

import type {
    IWorkoutHistory,
    WorkoutHistoryFilters,
    WorkoutHistoryStatus
} from "../types/workoutHistory.types";


export const useWorkoutHistory = () => {

    // ==================== STATE ====================

    const [history, setHistory] =
        useState<IWorkoutHistory | null>(null);

    const [filters, setFilters] =
        useState<Required<WorkoutHistoryFilters>>({
            page: 1,
            limit: 10,
            status: WorkoutStatus.COMPLETED
        });

    const [loading, setLoading] = useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH HISTORY ====================

    useEffect(() => {

        let ignore = false;

        const fetchHistory = async () => {

            try {

                const data =
                    await getWorkoutHistory(filters);

                if (!ignore) {

                    setHistory(data);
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

        void fetchHistory();

        return () => {
            ignore = true;
        };

    }, [filters, refreshCount]);


    // ==================== CHANGE PAGE ====================

    const setPage = (page: number) => {

        if (!Number.isInteger(page) || page < 1) {
            return;
        }

        setLoading(true);
        setError(null);

        setFilters(previous => ({
            ...previous,
            page
        }));

    };


    // ==================== CHANGE LIMIT ====================

    const setLimit = (limit: number) => {

        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 50
        ) {
            return;
        }

        setLoading(true);
        setError(null);

        setFilters(previous => ({
            ...previous,
            limit,
            page: 1
        }));

    };


    // ==================== CHANGE STATUS ====================

    const setStatus = (status: WorkoutHistoryStatus) => {

        setLoading(true);
        setError(null);

        setFilters(previous => ({
            ...previous,
            status,
            page: 1
        }));

    };


    // ==================== NEXT PAGE ====================

    const nextPage = () => {

        if (!loading && history?.pagination.hasNextPage) {
            setPage(filters.page + 1);
        }

    };


    // ==================== PREVIOUS PAGE ====================

    const previousPage = () => {

        if (!loading && filters.page > 1) {
            setPage(filters.page - 1);
        }

    };


    // ==================== REFRESH ====================

    const refresh = () => {

        setLoading(true);
        setError(null);

        setRefreshCount(previous => previous + 1);

    };


    // ==================== RETURN ====================

    return {

        workouts: history?.workouts ?? [],
        pagination: history?.pagination ?? null,

        filters,
        loading,
        error,

        setPage,
        setLimit,
        setStatus,

        nextPage,
        previousPage,

        refresh

    };

};