import { useEffect, useState } from "react";

import {
    getAllWorkoutPlans,
    getNextWorkoutPlan
} from "../services/workoutPlan.service";

import {
    getErrorMessage
} from "../utils/apiError";

import type {
    IWorkoutPlan,
    INextWorkoutPlan
} from "../types/workoutPlan.types";


export const useWorkoutPlans = () => {

    // ==================== STATE ====================

    const [plans, setPlans] =
        useState<IWorkoutPlan[]>([]);

    const [nextPlan, setNextPlan] =
        useState<INextWorkoutPlan | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH PLANS ====================

    useEffect(() => {

        let ignore = false;

        const fetchPlans = async () => {

            try {

                const [workoutPlans, upcomingPlan] =
                    await Promise.all([
                        getAllWorkoutPlans(),
                        getNextWorkoutPlan()
                    ]);

                if (!ignore) {

                    setPlans(workoutPlans);
                    setNextPlan(upcomingPlan);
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

        void fetchPlans();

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
        plans,
        nextPlan,
        loading,
        error,
        refresh
    };

};