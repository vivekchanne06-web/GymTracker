import { Router } from "express";

import {
    getAllWorkoutPlansController,
    getNextWorkoutPlanController
} from "../controllers/workoutPlan.controller.ts";

const router = Router();


// Get all workout plans
router.get("/", getAllWorkoutPlansController);


// Get the next workout plan
router.get("/next", getNextWorkoutPlanController);


export default router;