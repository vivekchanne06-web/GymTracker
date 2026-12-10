import { useEffect, useState } from "react";

import {
    getDashboard
} from "../services/dashboard.service";

import {
    getErrorMessage
} from "../utils/apiError";

import type {
    IDashboard
} from "../types/dashboard.types";


export const useDashboard = () => {

    // ==================== STATE ====================

    const [dashboard, setDashboard] =
        useState<IDashboard | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH DASHBOARD ====================

    useEffect(() => {

        let ignore = false;

        const fetchDashboard = async () => {

            try {

                const data = await getDashboard();

                if (!ignore) {
                    setDashboard(data);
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

        void fetchDashboard();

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
        dashboard,
        loading,
        error,
        refresh
    };

};