import type { RequestHandler } from "express";

import {
    getAllWorkoutPlans,
    getNextWorkoutPlan
} from "../services/workoutPlan.service.ts";


// Get all predefined workout plans
export const getAllWorkoutPlansController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const plans = await getAllWorkoutPlans();

        res.status(200).json({
            success: true,
            data: plans
        });

    } catch (error) {
        next(error);
    }
};


// Get the next recommended workout plan
export const getNextWorkoutPlanController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const plan = await getNextWorkoutPlan();

        res.status(200).json({
            success: true,
            data: plan
        });

    } catch (error) {
        next(error);
    }
};