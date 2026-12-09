import { Router } from "express";

import {
    getBodyCompositionController,
    getBodyMeasurementProgressController
} from "../controllers/bodyAnalytics.controller.ts";

const router = Router();


// Get current body composition
router.get("/composition", getBodyCompositionController);


// Get historical body measurement progress
router.get("/progress", getBodyMeasurementProgressController);


export default router;