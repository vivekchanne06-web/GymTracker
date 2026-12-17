import type { RequestHandler } from "express";

import {
    getWorkoutHistory,
    getWorkoutById
} from "../services/workoutHistory.service.ts";

import {
    getWorkoutSummary
} from "../services/workoutSummary.service.ts";

import { WorkoutStatus } from "../types/workoutSession.types.ts";


// Get paginated workout history
export const getWorkoutHistoryController: RequestHandler = async (
    req,
    res
) => {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    const status = (
        req.query.status ?? WorkoutStatus.COMPLETED
    ) as WorkoutStatus;

    const history = await getWorkoutHistory(req.auth!.userId, page,
        limit,
        status
    );

    res.status(200).json({
        success: true,
        data: history
    });
};


// Get complete details of a workout
export const getWorkoutByIdController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);

    const workout = await getWorkoutById(req.auth!.userId, sessionId);

    res.status(200).json({
        success: true,
        data: workout
    });
};


// Get completed workout statistics
export const getWorkoutSummaryController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);

    const summary = await getWorkoutSummary(req.auth!.userId, sessionId);

    res.status(200).json({
        success: true,
        data: summary
    });
};