import { Router } from "express";

import {
    getAllExercisesController,
    getExerciseBySlugController,
    getExerciseAlternativesController,
    getPreviousExercisePerformanceController,
    getExerciseProgressController
} from "../controllers/exercise.controller.ts";

const router = Router();


// Get all exercises with optional filters
router.get("/", getAllExercisesController);

// Get alternative exercises
router.get("/:slug/alternatives",getExerciseAlternativesController);

// Get previous exercise performance
router.get("/:slug/previous",getPreviousExercisePerformanceController);

// Get exercise progress and personal records
router.get("/:slug/progress",getExerciseProgressController);

// Get individual exercise details
router.get("/:slug", getExerciseBySlugController);


export default router;