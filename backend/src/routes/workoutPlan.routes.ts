import { Router } from "express";

import {
    saveDay, removeDay,
    getAllWorkoutPlansController,
    getNextWorkoutPlanController
} from "../controllers/workoutPlan.controller.ts";

const router = Router();


// Get all workout plans
router.get("/", getAllWorkoutPlansController);


// Get the next workout plan
router.get("/next", getNextWorkoutPlanController);


router.route("/:day").put(saveDay).delete(removeDay);

export default router;