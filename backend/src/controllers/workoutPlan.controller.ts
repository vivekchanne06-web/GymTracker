import type { RequestHandler } from "express";

import {
    getVisibleWorkoutPlans,
    getNextWorkoutPlan
} from "../services/workoutPlan.service.ts";


// Get authenticated user's workout plans
export const getAllWorkoutPlansController: RequestHandler = async (
    req,
    res
) => {
    const plans = await getVisibleWorkoutPlans(
        req.auth!.userId
    );

    res.status(200).json({
        success: true,
        data: plans
    });
};


// Get authenticated user's next workout plan
export const getNextWorkoutPlanController: RequestHandler = async (
    req,
    res
) => {
    const plan = await getNextWorkoutPlan(
        req.auth!.userId
    );

    res.status(200).json({
        success: true,
        data: plan
    });
};