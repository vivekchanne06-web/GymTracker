import { Router } from "express";

import {
    getDashboardController
} from "../controllers/dashboard.controller.ts";

const router = Router();


// Get dashboard information
router.get("/", getDashboardController);


export default router;