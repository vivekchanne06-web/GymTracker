import { request } from "../api/client";
import { useEffect, useRef, useState } from "react";

import * as measurementService from "../services/bodyMeasurement.service";

import { getErrorMessage } from "../utils/apiError";

import type {
    IBodyMeasurement,
    CreateBodyMeasurementInput,
    UpdateBodyMeasurementInput,
} from "../types/bodyMeasurement.types";

export const useBodyMeasurements = () => {
    // ==================== STATE ====================

    const [cursor, more] = useState<string>();
    const [measurements, setMeasurements] = useState<IBodyMeasurement[]>([]);

    const [loading, setLoading] = useState(true);

    const [mutating, setMutating] = useState(false);

    const [error, setError] = useState<string | null>(null);

    const [needsRefresh, setNeedsRefresh] = useState(true);

    const [refreshCount, setRefreshCount] = useState(0);

    // ==================== REFERENCES ====================

    const requestLock = useRef(true);

    const synchronizedRef = useRef(false);

    // ==================== FETCH MEASUREMENTS ====================

    useEffect(() => {
        let ignore = false;

        const fetchMeasurements = async () => {
            try {
                const data = await request<IBodyMeasurement[]>("/body-measurements");

                if (!ignore) {
                    setMeasurements(data.data);
                    more(data.nextCursor);
                    setError(null);

                    synchronizedRef.current = true;
                    setNeedsRefresh(false);
                }
            } catch (error) {
                if (!ignore) {
                    setError(getErrorMessage(error));

                    synchronizedRef.current = false;
                    setNeedsRefresh(true);
                }
            } finally {
                if (!ignore) {
                    requestLock.current = false;
                    setLoading(false);
                }
            }
        };

        void fetchMeasurements();

        return () => {
            ignore = true;
        };
    }, [refreshCount]);

    // ==================== MUTATION HANDLER ====================

    const runMutation = async <T>(operation: () => Promise<T>): Promise<T | null> => {
        if (requestLock.current) {
            return null;
        }

        if (!synchronizedRef.current) {
            setError("Refresh your measurements before making changes.");

            return null;
        }

        requestLock.current = true;

        setMutating(true);
        setError(null);

        try {
            const result = await operation();

            // Reload history after successful mutation
            try {
                const data = await request<IBodyMeasurement[]>("/body-measurements");

                setMeasurements(data.data);
                more(data.nextCursor);

                synchronizedRef.current = true;
                setNeedsRefresh(false);
            } catch (error) {
                synchronizedRef.current = false;
                setNeedsRefresh(true);

                setError(`Changes saved, but refresh failed. ${getErrorMessage(error)}`);
            }

            return result;
        } catch (error) {
            setError(getErrorMessage(error));

            synchronizedRef.current = false;
            setNeedsRefresh(true);

            return null;
        } finally {
            requestLock.current = false;
            setMutating(false);
        }
    };

    // ==================== ADD MEASUREMENT ====================

    const addBodyMeasurement = (data: CreateBodyMeasurementInput) => {
        return runMutation(() => measurementService.addBodyMeasurement(data));
    };

    // ==================== UPDATE MEASUREMENT ====================

    const updateBodyMeasurement = (measurementId: string, data: UpdateBodyMeasurementInput) => {
        return runMutation(() => measurementService.updateBodyMeasurement(measurementId, data));
    };

    // ==================== DELETE MEASUREMENT ====================

    const deleteBodyMeasurement = (measurementId: string) => {
        return runMutation(() => measurementService.deleteBodyMeasurement(measurementId));
    };

    // ==================== REFRESH ====================

    const refresh = () => {
        if (requestLock.current) {
            return;
        }

        requestLock.current = true;

        setLoading(true);
        setError(null);

        setRefreshCount((previous) => previous + 1);
    };

    // ==================== DERIVED STATE ====================

    const latestMeasurement = measurements[0] ?? null;

    // ==================== RETURN ====================

    return {
        measurements,
        cursor,
        loadMore: async () => {
            if (!cursor || requestLock.current) return;
            requestLock.current = true;
            setMutating(true);
            try {
                const page = await request<IBodyMeasurement[]>(
                    "/body-measurements?cursor=" + encodeURIComponent(cursor),
                );
                setMeasurements((rows) => [...rows, ...page.data]);
                more(page.nextCursor);
                setError(null);
            } catch (e) {
                setError(getErrorMessage(e));
            } finally {
                requestLock.current = false;
                setMutating(false);
            }
        },
        latestMeasurement,

        loading,
        mutating,
        error,
        needsRefresh,

        busy: loading || mutating,

        addBodyMeasurement,
        updateBodyMeasurement,
        deleteBodyMeasurement,

        refresh,
    };
};
