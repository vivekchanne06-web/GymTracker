import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import aiRoutes from "../../routes/ai.routes.ts";
import { errorHandler } from "../../middleware/error.middleware.ts";
import { generateDurableWorkoutRecommendation } from "../../services/ai/durableRecommendation.service.ts";
import { currentRecommendation, recommendationHistory, recommendationVersion } from "../../services/ai/recommendationRead.service.ts";
import { recordRecommendationDecision } from "../../services/ai/recommendationDecision.service.ts";
import { getLinkedRecommendationOutcome } from "../../services/ai/recommendationOutcome.service.ts";
import { AIProviderError } from "../../services/ai/provider.ts";
import { RecommendationValidationError } from "../../services/ai/recommendation.schema.ts";
import { RecommendationHistoryError } from "../../services/ai/recommendationHistory.policy.ts";
import { RecommendationDecisionError } from "../../services/ai/recommendationDecision.policy.ts";
import { AIContextError } from "../../services/ai/workoutTarget.ts";
import { syntheticOwner as owner, syntheticResult } from "../fixtures/aiRecommendation.fixture.ts";

vi.mock("../../services/ai/durableRecommendation.service.ts");
// Keep publicRevision real: response privacy must be tested.
vi.mock("../../services/ai/recommendationRead.service.ts", async importOriginal => ({
    ...await importOriginal<typeof import("../../services/ai/recommendationRead.service.ts")>(),
    currentRecommendation: vi.fn(), recommendationHistory: vi.fn(), recommendationVersion: vi.fn(),
}));
vi.mock("../../services/ai/recommendationDecision.service.ts");
vi.mock("../../services/ai/recommendationOutcome.service.ts");
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
    req.auth = { userId: req.header("x-test-owner") ?? owner } as NonNullable<typeof req.auth>;
    next();
});
app.use("/ai", aiRoutes);
app.use(errorHandler);
const id = "200000000000000000000001";
const root = "/ai/recommendations";
const base = root + "/" + id;
const fixture = { ...syntheticResult(), contextFingerprint: "private-hash", consent: { revision: 1 } };
describe("recommendation route boundaries", () => {
    it("takes only the inline check-in and explicit regeneration; redacts internal fingerprint and consent", async () => {
        vi.mocked(generateDurableWorkoutRecommendation).mockResolvedValue({
            historyId: id, reused: false, currentVersion: 1, attemptNumber: 1, revision: fixture,
        } as never);
        const input = { checkIn: { synthetic: true }, regeneration: { expectedAttempt: 1 } };
        const r = await request(app).post(root).send(input).expect(201);
        expect(generateDurableWorkoutRecommendation).toHaveBeenCalledWith(owner, input.checkIn, input.regeneration);
        expect(r.body.data.revision).not.toHaveProperty("contextFingerprint");
        expect(r.body.data.revision).not.toHaveProperty("consent");
        await request(app).post(root).send({ ...input, owner: "other" }).expect(400);
        await request(app).post(root + "?model=other").send(input).expect(400);
    });
    it("forwards reads and decisions only to owner-scoped services", async () => {
        vi.mocked(currentRecommendation).mockResolvedValue(null as never);
        vi.mocked(recommendationHistory).mockResolvedValue({ entries: [], nextCursor: null });
        vi.mocked(recommendationVersion).mockResolvedValue(null as never);
        vi.mocked(recordRecommendationDecision).mockResolvedValue({ decisionSequence: 1 } as never);
        vi.mocked(getLinkedRecommendationOutcome).mockResolvedValue(null);
        await request(app).get(root + "/current").expect(200);
        await request(app).get(root + "?limit=1").expect(200);
        await request(app).get(base + "?version=2").expect(200);
        await request(app).post(base + "/decisions").send({ decision: { action: "reject" } }).expect(201);
        await request(app).get("/ai/outcomes/" + id).expect(200);
        expect(currentRecommendation).toHaveBeenCalledWith(owner);
        expect(recommendationHistory).toHaveBeenCalledWith(owner, { limit: "1" });
        expect(recommendationVersion).toHaveBeenCalledWith(owner, id, { version: "2" });
        expect(recordRecommendationDecision).toHaveBeenCalledWith(owner, id, { action: "reject" }, undefined);
        expect(getLinkedRecommendationOutcome).toHaveBeenCalledWith(owner, id);
        await request(app).get(root + "/current?owner=other").expect(400);
        await request(app).post(base + "/decisions").send({ decision: {}, userId: "other" }).expect(400);
        await request(app).get("/ai/outcomes/" + id + "?userId=other").expect(400);
    });
    it.each([
        [new AIProviderError("RATE_LIMITED"), 429], [new AIProviderError("TIMEOUT"), 504],
        [new AIProviderError("NOT_CONFIGURED"), 503], [new AIProviderError("AUTHENTICATION_FAILED"), 503],
        [new AIProviderError("INVALID_RESPONSE"), 502], [new AIProviderError("REQUEST_BUDGET_EXCEEDED"), 422],
        [new RecommendationValidationError("INSUFFICIENT_EVIDENCE"), 502],
        [new RecommendationHistoryError("REGENERATION_REQUIRED"), 409],
        [new RecommendationDecisionError("DECISION_NOT_FOUND"), 404],
        [new AIContextError("CONTEXT_TOO_LARGE"), 422],
    ] as const)("returns typed safe errors (%#)", async (error, status) => {
        vi.mocked(recommendationVersion).mockRejectedValueOnce(error);
        const r = await request(app).get(base).expect(status);
        expect(r.body).toEqual({ success: false, code: error.code, message: error.message });
    });
    it("limits generation requests by account without blocking local reads or another owner", async () => {
        vi.mocked(generateDurableWorkoutRecommendation).mockClear().mockResolvedValue({
            historyId: id, reused: true, currentVersion: 1, attemptNumber: 1, revision: fixture,
        } as never);
        const rateOwner = "100000000000000000000002";
        for (let i = 0; i < 6; i++) await request(app).post(root).set("x-test-owner", rateOwner).send({ checkIn: {} }).expect(200);
        await request(app).post(root).set("x-test-owner", rateOwner).send({ checkIn: {} }).expect(429);
        expect(generateDurableWorkoutRecommendation).toHaveBeenCalledTimes(6);
        await request(app).get(root + "/current").set("x-test-owner", rateOwner).expect(200);
        await request(app).post(root).set("x-test-owner", "100000000000000000000003").send({ checkIn: {} }).expect(200);
    });
});
