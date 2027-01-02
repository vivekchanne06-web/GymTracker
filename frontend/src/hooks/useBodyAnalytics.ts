import { useEffect, useState } from "react";

import { getBodyComposition, getBodyMeasurementProgress } from "../services/bodyAnalytics.service";

import { getErrorMessage } from "../utils/apiError";

import type { IBodyComposition, IBodyMeasurementProgress } from "../types/bodyAnalytics.types";

export const useBodyAnalytics = (includeComposition = true) => {
    // ==================== STATE ====================

    const [composition, setComposition] = useState<IBodyComposition | null>(null);

    const [progress, setProgress] = useState<IBodyMeasurementProgress | null>(null);

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState<string | null>(null);

    const [refreshCount, setRefreshCount] = useState(0);

    // ==================== FETCH ANALYTICS ====================

    useEffect(() => {
        const controller = new AbortController();

        const fetchAnalytics = async () => {
            try {
                const [compositionData, progressData] = await Promise.all([
                    includeComposition ? getBodyComposition(controller.signal) : null,
                    getBodyMeasurementProgress(controller.signal),
                ]);

                if (!controller.signal.aborted) {
                    setComposition(compositionData);
                    setProgress(progressData);

                    setError(null);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setError(getErrorMessage(error));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        void fetchAnalytics();

        return () => {
            controller.abort();
        };
    }, [refreshCount, includeComposition]);

    // ==================== REFRESH ====================

    const refresh = () => {
        setLoading(true);
        setError(null);

        setRefreshCount((previous) => previous + 1);
    };

    // ==================== RETURN ====================

    return {
        composition,
        progress,

        loading,
        error,

        refresh,
    };
};
