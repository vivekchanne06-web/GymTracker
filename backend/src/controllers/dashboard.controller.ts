import type { RequestHandler } from "express";

import {
    getDashboard
} from "../services/dashboard.service.ts";


// Get complete dashboard information
export const getDashboardController: RequestHandler = async (
    req,
    res
) => {
    const dashboard = await getDashboard(req.auth!.userId,req.query);

    res.status(200).json({
        success: true,
        data: dashboard
    });
};