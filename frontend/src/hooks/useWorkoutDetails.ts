import { useEffect, useState } from "react";

import { getWorkoutById, getWorkoutSummary } from "../services/workoutHistory.service";

import { getErrorMessage } from "../utils/apiError";

import { WorkoutStatus } from "../types/workoutSession.types";

import type { IWorkoutSession } from "../types/workoutSession.types";

import type { IWorkoutSummary } from "../types/workoutHistory.types";

interface WorkoutDetailsData {
    sessionId: string;
    refreshCount: number;

    workout: IWorkoutSession | null;
    summary: IWorkoutSummary | null;

    error: string | null;
}

export const useWorkoutDetails = (sessionId: string) => {
    // ==================== STATE ====================

    const [details, setDetails] = useState<WorkoutDetailsData | null>(null);

    const [refreshCount, setRefreshCount] = useState(0);

    // ==================== FETCH DETAILS ====================

    useEffect(() => {
        let ignore = false;

        if (!sessionId) {
            return;
        }

        const fetchDetails = async () => {
            try {
                const workout = await getWorkoutById(sessionId);

                if (ignore) {
                    return;
                }

                // Summary is available only for completed workouts
                const summary =
                    workout.status === WorkoutStatus.COMPLETED || workout.status === WorkoutStatus.PARTIAL
                        ? await getWorkoutSummary(sessionId).catch(()=>null)
                        : null;

                if (!ignore) {
                    setDetails({
                        sessionId,
                        refreshCount,
                        workout,
                        summary,
                        error: null,
                    });
                }
            } catch (error) {
                if (!ignore) {
                    setDetails({
                        sessionId,
                        refreshCount,
                        workout: null,
                        summary: null,
                        error: getErrorMessage(error),
                    });
                }
            }
        };

        void fetchDetails();
        const updated=()=>{void fetchDetails();};
        window.addEventListener("workout-synced",updated);

        return () => {
            window.removeEventListener("workout-synced",updated);
            ignore = true;
        };
    }, [sessionId, refreshCount]);

    // ==================== DERIVED STATE ====================

    const isCurrentRequest = details?.sessionId === sessionId && details.refreshCount === refreshCount;

    // ==================== REFRESH ====================

    const refresh = () => {
        setRefreshCount((previous) => previous + 1);
    };

    // ==================== RETURN ====================

    return {
        workout: isCurrentRequest ? details.workout : null,

        summary: isCurrentRequest ? details.summary : null,

        loading: Boolean(sessionId) && !isCurrentRequest,

        error: !sessionId ? "Workout session ID is required." : isCurrentRequest ? details.error : null,

        refresh,
    };
};
