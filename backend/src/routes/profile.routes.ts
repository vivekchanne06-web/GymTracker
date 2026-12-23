import { Router } from "express";
import {
    getProfileController, saveProfileController, preferences, onboarding,
    finishOnboarding, account, removeAccount
} from "../controllers/profile.controller.ts";

import {exportFitness} from "../services/analytics/export.ts";
const router = Router();
router.get("/account/export/:section",async(req,res)=>{
    res.json({success:true,data:await exportFitness(req.auth!.userId,req.params.section,req.query)});
});
router.get("/users/me", account);
router.delete("/account", removeAccount);
router.route("/profile").get(getProfileController).put(saveProfileController).patch(saveProfileController);
router.route("/preferences").get(preferences).patch(preferences);
router.route("/onboarding").get(onboarding).patch(onboarding);
router.post("/onboarding/complete", finishOnboarding);

export default router;
