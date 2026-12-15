import { Router } from "express";

import {
    googleLogin,
    googleCallback,
    getCurrentSession,
    logout
} from "../controllers/auth.controller.ts";

const router = Router();


// ==================== GOOGLE AUTHENTICATION ====================

router.get("/google", googleLogin);

router.get("/google/callback", googleCallback);


// ==================== SESSION MANAGEMENT ====================

router.get("/session", getCurrentSession);

router.post("/logout", logout);


export default router;