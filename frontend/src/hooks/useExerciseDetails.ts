import { isAxiosError } from "axios";
import { useEffect, useState } from "react";

import {
    getExerciseBySlug,
    getExerciseAlternatives,
    getPreviousExercisePerformance,
    getExerciseProgress
} from "../services/exercise.service";

import {
    getErrorMessage
} from "../utils/apiError";

import type {
    IExercise
} from "../types/exercise.types";

import type {
    IPreviousExercisePerformance,
    IExerciseProgress
} from "../types/exercisePerformance.types";


// ==================== DETAILS STATE ====================

interface ExerciseDetailsData {
    exercise: IExercise;
    alternatives: IExercise[];
    previousPerformance: IPreviousExercisePerformance | null;
    progress: IExerciseProgress | null;
}


// ==================== CUSTOM HOOK ====================

function optionalHistory(error: unknown) {
    if (isAxiosError(error) && (!error.response || error.response.status >= 500)) return null;
    throw error;
}

export const useExerciseDetails = (slug: string) => {

    const [details, setDetails] =
        useState<ExerciseDetailsData | null>(null);

    const [loadedSlug, setLoadedSlug] =
        useState<string | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH DETAILS ====================

    useEffect(() => {

        let ignore = false;

        if (!slug) {
            return;
        }

        const fetchDetails = async () => {

            try {

                const [
                    exercise,
                    alternatives,
                    previousPerformance,
                    progress
                ] = await Promise.all([
                    getExerciseBySlug(slug),
                    getExerciseAlternatives(slug),
                    getPreviousExercisePerformance(slug).catch(optionalHistory),
                    getExerciseProgress(slug).catch(optionalHistory)
                ]);

                if (!ignore) {

                    setDetails({
                        exercise,
                        alternatives,
                        previousPerformance,
                        progress
                    });

                    setError(null);

                }

            } catch (error) {

                if (!ignore) {

                    setDetails(null);

                    setError(getErrorMessage(error));

                }

            } finally {

                if (!ignore) {

                    setLoadedSlug(slug);
                    setLoading(false);

                }

            }

        };

        void fetchDetails();

        return () => {
            ignore = true;
        };

    }, [slug, refreshCount]);


    // ==================== REFRESH ====================

    const refresh = () => {

        setLoading(true);
        setError(null);

        setRefreshCount(previous => previous + 1);

    };


    // ==================== DERIVED STATE ====================

    const isCurrentExercise = loadedSlug === slug;


    // ==================== RETURN ====================

    return {

        exercise: isCurrentExercise
            ? details?.exercise ?? null
            : null,

        alternatives: isCurrentExercise
            ? details?.alternatives ?? []
            : [],

        previousPerformance: isCurrentExercise
            ? details?.previousPerformance ?? null
            : null,

        progress: isCurrentExercise
            ? details?.progress ?? null
            : null,

        loading: Boolean(slug) &&
            (loading || !isCurrentExercise),

        error: !slug
            ? "Exercise slug is required."
            : isCurrentExercise
                ? error
                : null,

        refresh

    };

};