import { Router } from "express";

import {
    getAllWorkoutPlansController,
    getNextWorkoutPlanController
} from "../controllers/workoutPlan.controller.ts";

const router = Router();

router.get("/", getAllWorkoutPlansController);

router.get("/next", getNextWorkoutPlanController);

// Legacy write endpoints are retired after V2 migration.
router.route("/:day")
    .put((_req, res) => {
        res.status(410).json({
            success: false,
            message: "Use the workout program API to update workout plans"
        });
    })
    .delete((_req, res) => {
        res.status(410).json({
            success: false,
            message: "Use the workout program API to archive workout plans"
        });
    });

export default router;