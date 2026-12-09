import type { RequestHandler } from "express";

import {
    getDashboard
} from "../services/dashboard.service.ts";


// Get complete dashboard information
export const getDashboardController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const dashboard = await getDashboard();

        res.status(200).json({
            success: true,
            data: dashboard
        });

    } catch (error) {
        next(error);
    }
};