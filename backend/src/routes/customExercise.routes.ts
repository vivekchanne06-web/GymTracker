import { Router } from "express";
import {
    getCustomExercisesController, createCustomExerciseController,
    updateCustomExerciseController, archiveCustomExerciseController
} from "../controllers/exercise.controller.ts";

const router = Router();
router.get("/", getCustomExercisesController);
router.post("/", createCustomExerciseController);
router.patch("/:id", updateCustomExerciseController);
router.delete("/:id", archiveCustomExerciseController);
export default router;
