import { Router } from "express";
import {
    getProfileController, saveProfileController, preferences, onboarding,
    finishOnboarding, account, removeAccount
} from "../controllers/profile.controller.ts";

const router = Router();
router.get("/users/me", account);
router.delete("/account", removeAccount);
router.route("/profile").get(getProfileController).put(saveProfileController).patch(saveProfileController);
router.route("/preferences").get(preferences).patch(preferences);
router.route("/onboarding").get(onboarding).patch(onboarding);
router.post("/onboarding/complete", finishOnboarding);

export default router;
