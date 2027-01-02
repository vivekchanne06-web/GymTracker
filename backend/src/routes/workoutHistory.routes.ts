import { Router } from "express";

import {
    getWorkoutHistoryController,
    getWorkoutByIdController,
    getWorkoutSummaryController,
    correctWorkoutRecordController
} from "../controllers/workoutHistory.controller.ts";

const router = Router();


// Get paginated workout history
router.get("/", getWorkoutHistoryController);


// Get workout summary
router.get("/:sessionId/summary",getWorkoutSummaryController);
router.patch("/:sessionId/correction", correctWorkoutRecordController);


// Get complete workout details
router.get("/:sessionId",getWorkoutByIdController );


export default router;
