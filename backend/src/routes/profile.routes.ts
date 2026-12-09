import { Router } from "express";

import {
    getProfileController,
    saveProfileController
} from "../controllers/profile.controller.ts";

const router = Router();


// Get personal profile
router.get("/", getProfileController);


// Create or update personal profile
router.put("/", saveProfileController);


export default router;