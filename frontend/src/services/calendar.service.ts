import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    ICalendarDay,
    ITodayWorkoutStatus
} from "../types/calendar.types";


// Get workout attendance calendar
export const getWorkoutCalendar = async (
): Promise<ICalendarDay[]> => {

    const response = await api.get<
        ApiResponse<ICalendarDay[]>
    >("/calendar");

    return response.data.data;
};


// Get today's workout status
export const getTodayWorkoutStatus = async (
): Promise<ITodayWorkoutStatus> => {

    const response = await api.get<
        ApiResponse<ITodayWorkoutStatus>
    >("/calendar/today");

    return response.data.data;
};