import { Router } from "express";

import {
    getAllExercisesController,
    getExerciseBySlugController,
    getExerciseAlternativesController,
    getPreviousExercisePerformanceController,
    getExerciseProgressController
} from "../controllers/exercise.controller.ts";

import { getExerciseHistory } from "../services/analytics/history.ts";
const router = Router();

router.get("/:slug/history",async (req,res)=>{
    res.json({success:true,data:await getExerciseHistory(req.auth!.userId,req.params.slug,req.query)});
});
router.get("/:slug/strength-profile",getExerciseProgressController);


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