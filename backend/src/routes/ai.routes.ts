import { Router } from "express";
import { getAIConsent, grantAIConsent, revokeAIConsent } from "../services/ai/consent.service.ts";
import { AIConsentError } from "../services/ai/consent.policy.ts";
import { AISafetyError } from "../services/ai/safety.policy.ts";
import { getAICheckInForm } from "../services/ai/safety.service.ts";

import { generateDurableWorkoutRecommendation } from "../services/ai/durableRecommendation.service.ts";
import { currentRecommendation, recommendationHistory, recommendationVersion, publicRevision } from "../services/ai/recommendationRead.service.ts";
import { recordRecommendationDecision } from "../services/ai/recommendationDecision.service.ts";
import { getLinkedRecommendationOutcome } from "../services/ai/recommendationOutcome.service.ts";
import { RecommendationHistoryError } from "../services/ai/recommendationHistory.policy.ts";
import { RecommendationDecisionError } from "../services/ai/recommendationDecision.policy.ts";
import { aiOwnerGenerationLimiter, aiSharedGenerationLimiter } from "../middleware/rateLimit.middleware.ts";

import coach from "./coach.routes.ts";
const router = Router();
router.use("/coach", coach);
// Use the existing authenticated API, CSRF, no-store and rate-limit middleware.
// All data access uses the authenticated owner, never a supplied owner ID.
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

const body = (input: unknown, required: string, optional: string, error: Error): Record<string, unknown> => {
    if (!input || typeof input !== "object" || Array.isArray(input) || !Object.hasOwn(input, required) ||
        Object.keys(input).some(k => k !== required && k !== optional)) throw error;
    return input as Record<string, unknown>;
};
router.post("/recommendations", aiOwnerGenerationLimiter, aiSharedGenerationLimiter, async (req, res) => {
    const error = new RecommendationHistoryError("INVALID_GENERATION_REQUEST");
    if (Object.keys(req.query).length) throw error;
    const input = body(req.body, "checkIn", "regeneration", error);
    const { revision, ...result } = await generateDurableWorkoutRecommendation(req.auth!.userId, input.checkIn, input.regeneration);
    res.status(result.reused ? 200 : 201).json({ success: true, data: { ...result, revision: publicRevision(revision) } });
});
router.get("/recommendations/current", async (req, res) => {
    if (Object.keys(req.query).length) throw new RecommendationHistoryError("INVALID_GENERATION_REQUEST");
    res.json({ success: true, data: await currentRecommendation(req.auth!.userId) });
});
router.get("/recommendations", async (req, res) => {
    res.json({ success: true, data: await recommendationHistory(req.auth!.userId, req.query) });
});
router.get("/recommendations/:historyId", async (req, res) => {
    res.json({ success: true, data: await recommendationVersion(req.auth!.userId, req.params.historyId!, req.query) });
});
router.post("/recommendations/:historyId/decisions", async (req, res) => {
    const error = new RecommendationDecisionError("INVALID_DECISION");
    if (Object.keys(req.query).length) throw error;
    const input = body(req.body, "decision", "checkIn", error);
    res.status(201).json({ success: true, data: await recordRecommendationDecision(req.auth!.userId, req.params.historyId!, input.decision, input.checkIn) });
});
router.get("/outcomes/:sessionId", async (req, res) => {
    if (Object.keys(req.query).length) throw new RecommendationDecisionError("INVALID_DECISION");
    res.json({ success: true, data: await getLinkedRecommendationOutcome(req.auth!.userId, req.params.sessionId!) });
});

export default router;
