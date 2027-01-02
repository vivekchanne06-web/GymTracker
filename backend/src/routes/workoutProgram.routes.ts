import { Router } from "express";

import {
    createWorkoutProgramController,
    listWorkoutProgramsController,
    getWorkoutProgramController,
    updateWorkoutProgramController,
    listWorkoutTemplatesController,
    getWorkoutTemplateController,
    copyWorkoutTemplateController,
    activateWorkoutProgramController,
    deactivateWorkoutProgramController,
    archiveWorkoutProgramController,
    duplicateWorkoutProgramController,
    updateWorkoutProgramScheduleController,
    getCurrentWorkoutScheduleController,
    getNextScheduledWorkoutController
} from "../controllers/workoutProgram.controller.ts";

const router = Router();

// Workout program management
router.route("/workout-plans/programs")
    .get(listWorkoutProgramsController)
    .post(createWorkoutProgramController);

router.route("/workout-plans/programs/:id")
    .get(getWorkoutProgramController)
    .put(updateWorkoutProgramController)
    .delete(archiveWorkoutProgramController);

// Program lifecycle
router.post(
    "/workout-plans/programs/:id/activate",
    activateWorkoutProgramController
);

router.post(
    "/workout-plans/programs/:id/deactivate",
    deactivateWorkoutProgramController
);

router.post(
    "/workout-plans/programs/:id/duplicate",
    duplicateWorkoutProgramController
);

// Scheduling
router.patch(
    "/workout-plans/programs/:id/schedule",
    updateWorkoutProgramScheduleController
);

router.get(
    "/workout-plans/schedule/current",
    getCurrentWorkoutScheduleController
);

router.get(
    "/workout-plans/schedule/next",
    getNextScheduledWorkoutController
);

// Shared templates
router.get(
    "/workout-templates",
    listWorkoutTemplatesController
);

router.get(
    "/workout-templates/:id",
    getWorkoutTemplateController
);

router.post(
    "/workout-templates/:id/copy",
    copyWorkoutTemplateController
);

export default router;