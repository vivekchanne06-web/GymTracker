import type { RequestHandler } from "express";

import {
    savePlan, archivePlan,
    getAllWorkoutPlans,
    getNextWorkoutPlan
} from "../services/workoutPlan.service.ts";


// Get authenticated user's workout plans
export const getAllWorkoutPlansController: RequestHandler = async (
    req,
    res
) => {
    const plans = await getAllWorkoutPlans(req.auth!.userId);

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
    const plan = await getNextWorkoutPlan(req.auth!.userId);

    res.status(200).json({
        success: true,
        data: plan
    });
};
export const saveDay: RequestHandler = async (req, res) => {
    const data = await savePlan(req.auth!.userId, Number(req.params.day), req.body);
    res.json({ success: true, data });
};

export const removeDay: RequestHandler = async (req, res) => {
    await archivePlan(req.auth!.userId, Number(req.params.day));
    res.json({ success: true });
};
