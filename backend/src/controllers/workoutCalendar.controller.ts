import type { RequestHandler } from "express";

import {
    getTodayWorkoutStatus,
    getWorkoutCalendar
} from "../services/workoutCalendar.service.ts";


// Get today's workout status
export const getTodayWorkoutStatusController: RequestHandler = async (
    req,
    res
) => {
    const { date, status, session } = await getTodayWorkoutStatus(req.auth!.userId);

    res.status(200).json({
        success: true,
        data: { date, status, session }
    });
};


// Get workout attendance calendar
export const getWorkoutCalendarController: RequestHandler = async (
    req,
    res
) => {
    const calendar = await getWorkoutCalendar(req.auth!.userId);

    res.status(200).json({
        success: true,
        data: calendar
    });
};
