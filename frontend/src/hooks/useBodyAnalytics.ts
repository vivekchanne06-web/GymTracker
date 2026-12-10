import { useEffect, useState } from "react";

import {
    getBodyComposition,
    getBodyMeasurementProgress
} from "../services/bodyAnalytics.service";

import { getErrorMessage } from "../utils/apiError";

import type {
    IBodyComposition,
    IBodyMeasurementProgress
} from "../types/bodyAnalytics.types";


export const useBodyAnalytics = () => {

    // ==================== STATE ====================

    const [composition, setComposition] =
        useState<IBodyComposition | null>(null);

    const [progress, setProgress] =
        useState<IBodyMeasurementProgress | null>(null);

    const [loading, setLoading] = useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH ANALYTICS ====================

    useEffect(() => {

        let ignore = false;

        const fetchAnalytics = async () => {

            try {

                const [compositionData, progressData] =
                    await Promise.all([
                        getBodyComposition(),
                        getBodyMeasurementProgress()
                    ]);

                if (!ignore) {

                    setComposition(compositionData);
                    setProgress(progressData);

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

        void fetchAnalytics();

        return () => {
            ignore = true;
        };

    }, [refreshCount]);


    // ==================== REFRESH ====================

    const refresh = () => {

        setLoading(true);
        setError(null);

        setRefreshCount(previous => previous + 1);

    };


    // ==================== RETURN ====================

    return {

        composition,
        progress,

        loading,
        error,

        refresh

    };

};