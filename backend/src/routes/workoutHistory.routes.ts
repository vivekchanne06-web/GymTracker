import { Router } from "express";

import {
    getWorkoutHistoryController,
    getWorkoutByIdController,
    getWorkoutSummaryController
} from "../controllers/workoutHistory.controller.ts";

const router = Router();


// Get paginated workout history
router.get("/", getWorkoutHistoryController);


// Get workout summary
router.get("/:sessionId/summary",getWorkoutSummaryController);


// Get complete workout details
router.get("/:sessionId",getWorkoutByIdController );


export default router;