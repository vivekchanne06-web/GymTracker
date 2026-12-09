import { Router } from "express";

import {
    addBodyMeasurementController,
    getLatestBodyMeasurementController,
    getBodyMeasurementHistoryController,
    getBodyMeasurementByIdController,
    updateBodyMeasurementController,
    deleteBodyMeasurementController
} from "../controllers/bodyMeasurement.controller.ts";

const router = Router();


// Record body measurement
router.post("/", addBodyMeasurementController);


// Get measurement history
router.get("/", getBodyMeasurementHistoryController);


// Get latest measurement
router.get("/latest", getLatestBodyMeasurementController);


// Get individual measurement
router.get("/:measurementId", getBodyMeasurementByIdController);


// Update measurement
router.patch("/:measurementId", updateBodyMeasurementController);


// Delete measurement
router.delete("/:measurementId", deleteBodyMeasurementController);


export default router;