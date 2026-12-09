import type { RequestHandler } from "express";

import {
    getTodayWorkoutStatus,
    getWorkoutCalendar
} from "../services/workoutCalendar.service.ts";


// Get today's workout status
export const getTodayWorkoutStatusController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const today = await getTodayWorkoutStatus();

        res.status(200).json({
            success: true,
            data: today
        });

    } catch (error) {
        next(error);
    }
};


// Get workout attendance calendar
export const getWorkoutCalendarController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const calendar = await getWorkoutCalendar();

        res.status(200).json({
            success: true,
            data: calendar
        });

    } catch (error) {
        next(error);
    }
};