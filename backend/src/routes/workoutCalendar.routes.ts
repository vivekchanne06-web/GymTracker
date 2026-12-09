import { Router } from "express";

import {
    getTodayWorkoutStatusController,
    getWorkoutCalendarController
} from "../controllers/workoutCalendar.controller.ts";

const router = Router();


// Get today's workout status
router.get("/today", getTodayWorkoutStatusController);


// Get workout attendance history
router.get("/", getWorkoutCalendarController);


export default router;