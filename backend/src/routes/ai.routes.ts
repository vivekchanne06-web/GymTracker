import { Router } from "express";
import { getAIConsent, grantAIConsent, revokeAIConsent } from "../services/ai/consent.service.ts";
import { AIConsentError } from "../services/ai/consent.policy.ts";
import { AISafetyError } from "../services/ai/safety.policy.ts";
import { getAICheckInForm } from "../services/ai/safety.service.ts";

const router = Router();
// Use the existing authenticated API, CSRF, no-store and rate-limit middleware.
// No recommendation-generation endpoint is exposed in this step.
router.use("/consent", (req, _res, next) => {
    if (Object.keys(req.query).length) return next(new AIConsentError("INVALID_INPUT"));
    next();
});
router.route("/consent")
    .get(async (req, res) => {
        res.json({ success: true, data: await getAIConsent(req.auth!.userId) });
    })
    .put(async (req, res) => {
        res.json({ success: true, data: await grantAIConsent(req.auth!.userId, req.body) });
    })
    .delete(async (req, res) => {
        if (req.body !== undefined && (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length))
            throw new AIConsentError("INVALID_INPUT");
        res.json({ success: true, data: await revokeAIConsent(req.auth!.userId) });
    });

// Fetch required form + exact upcoming target, without any history scan/inference.
// Submit answers inline with the future generation request, never as a stored record.
router.get("/check-in", async (req, res) => {
    if (Object.keys(req.query).length) throw new AISafetyError("INVALID_CHECK_IN");
    res.json({ success: true, data: await getAICheckInForm(req.auth!.userId) });
});

export default router;
