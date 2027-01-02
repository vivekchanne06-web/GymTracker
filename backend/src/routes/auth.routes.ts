import { Router, urlencoded } from "express";
import {
    googleLogin, googleCallback, getCurrentSession, listSessions,
    revokeSession, logout, logoutOthers, logoutAll
} from "../controllers/auth.controller.ts";
import { requireAuth } from "../middleware/requireAuth.middleware.ts";
import {
    googleLoginLimiter, googleCallbackLimiter, sessionLimiter, logoutLimiter
} from "../middleware/rateLimit.middleware.ts";


const router = Router();
router.get("/google", googleLoginLimiter, googleLogin);
router.post("/google", googleLoginLimiter, urlencoded({ extended: false, limit: "1kb" }), googleLogin);
router.get("/google/callback", googleCallbackLimiter, googleCallback);

router.use(sessionLimiter, requireAuth);
router.get("/session", getCurrentSession);
router.get("/sessions", listSessions);
router.delete("/sessions/:id", revokeSession);
router.post("/logout", logoutLimiter, logout);
router.post("/logout-others", logoutLimiter, logoutOthers);
router.post("/logout-all", logoutLimiter, logoutAll);

export default router;
