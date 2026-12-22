import { Router } from "express";

// Workout lifecycle controllers
import {
    getActiveWorkoutController,
    startWorkoutController,
    skipTodayWorkoutController,
    pauseWorkoutController,
    resumeWorkoutController,
    cancelWorkoutController,
    finishWorkoutController,
    updateWorkoutFeedbackController
} from "../controllers/workoutSession/session.controller.ts";

// Workout set controllers
import {
    updateWorkoutSetController,
    addWorkoutSetController,
    removeWorkoutSetController,
    reorderWorkoutSetsController
} from "../controllers/workoutSession/set.controller.ts";

// Workout exercise controllers
import {
    replaceExerciseController,
    addExerciseController,
    updateExerciseNotesController,
    skipExerciseController,
    unskipExerciseController,
    removeExerciseController,
    reorderExercisesController
} from "../controllers/workoutSession/exercise.controller.ts";

// Cardio controllers
import {
    addCardioController,
    updateCardioController,
    removeCardioController
} from "../controllers/workoutSession/cardio.controller.ts";

const router = Router();


// ==========================================
// Workout lifecycle routes
// ==========================================

// Get currently active workout
router.get("/active", getActiveWorkoutController);

// Start or resume workout
router.post("/start", startWorkoutController);

// Skip today's workout
router.post("/skip", skipTodayWorkoutController);

router.patch("/:sessionId/pause", pauseWorkoutController);
router.patch("/:sessionId/resume", resumeWorkoutController);

// Cancel active workout
router.patch("/:sessionId/cancel", cancelWorkoutController);

// Complete workout
router.patch("/:sessionId/finish", finishWorkoutController);
router.patch("/:sessionId/feedback", updateWorkoutFeedbackController);


// ==========================================
// Exercise management routes
// ==========================================

// Add extra exercise
router.post("/:sessionId/exercises",addExerciseController );

// Reorder exercises
router.patch("/:sessionId/exercises/reorder",reorderExercisesController);

// Replace exercise
router.patch("/:sessionId/exercises/:exerciseIndex/replace",replaceExerciseController);

router.patch("/:sessionId/exercises/:exerciseIndex/notes", updateExerciseNotesController);

// Skip exercise
router.patch("/:sessionId/exercises/:exerciseIndex/skip",skipExerciseController);

// Restore skipped exercise
router.patch("/:sessionId/exercises/:exerciseIndex/unskip",unskipExerciseController);

// Remove extra exercise
router.delete("/:sessionId/exercises/:exerciseIndex",removeExerciseController);


// ==========================================
// Workout set management routes
// ==========================================

// Add extra set
router.post("/:sessionId/exercises/:exerciseIndex/sets",addWorkoutSetController);

router.patch("/:sessionId/exercises/:exerciseIndex/sets/reorder", reorderWorkoutSetsController);

// Update workout set
router.patch("/:sessionId/exercises/:exerciseIndex/sets/:setRef", updateWorkoutSetController);

// Remove workout set
router.delete("/:sessionId/exercises/:exerciseIndex/sets/:setRef", removeWorkoutSetController);

// ==========================================
// Cardio management routes
// ==========================================

// Add cardio segment
router.post("/:sessionId/cardio", addCardioController);

// Update cardio segment
router.patch("/:sessionId/cardio/:cardioIndex",updateCardioController);

// Remove cardio segment
router.delete("/:sessionId/cardio/:cardioIndex",removeCardioController);


export default router;
