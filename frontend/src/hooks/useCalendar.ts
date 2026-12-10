import { useEffect, useState } from "react";

import {
    getWorkoutCalendar,
    getTodayWorkoutStatus
} from "../services/calendar.service";

import { getErrorMessage } from "../utils/apiError";

import type {
    ICalendarDay,
    ITodayWorkoutStatus
} from "../types/calendar.types";


export const useCalendar = () => {

    // ==================== STATE ====================

    const [calendar, setCalendar] =
        useState<ICalendarDay[]>([]);

    const [today, setToday] =
        useState<ITodayWorkoutStatus | null>(null);

    const [loading, setLoading] = useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);


    // ==================== FETCH CALENDAR ====================

    useEffect(() => {

        let ignore = false;

        const fetchCalendar = async () => {

            try {

                const [calendarData, todayData] =
                    await Promise.all([
                        getWorkoutCalendar(),
                        getTodayWorkoutStatus()
                    ]);

                if (!ignore) {

                    setCalendar(calendarData);
                    setToday(todayData);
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

        void fetchCalendar();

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
        calendar,
        today,
        loading,
        error,
        refresh
    };

};