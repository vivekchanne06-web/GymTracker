import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import aiRoutes from "../../routes/ai.routes.ts";
import { errorHandler } from "../../middleware/error.middleware.ts";
import { AISafetyError, AI_CHECK_IN_FORM } from "../../services/ai/safety.policy.ts";
import { AIConsentError } from "../../services/ai/consent.policy.ts";
import { getAICheckInForm } from "../../services/ai/safety.service.ts";

vi.mock("../../services/ai/safety.service.ts");
vi.mock("../../services/ai/consent.service.ts");
const owner = "100000000000000000000001";
const root = "/api/ai/check-in";
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
    req.auth = { userId: owner, sessionId: "synthetic-session", role: "user", expiresAt: new Date() } as NonNullable<typeof req.auth>;
    next();
});
app.use("/api/ai", aiRoutes);
app.use(errorHandler);

const data = {
    form: AI_CHECK_IN_FORM,
    target: { programId: "200000000000000000000001", dayId: "300000000000000000000001", planVersion: 0, scheduledDate: "2026-12-28" },
};
beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getAICheckInForm).mockResolvedValue(data);
});
describe("authenticated check-in form route", () => {
    it("returns the current form and exact server target using the authenticated identity", async () => {
        await request(app).get(root).expect(200, { success: true, data });
        expect(getAICheckInForm).toHaveBeenCalledExactlyOnceWith(owner);
    });
    it("does not accept a client target or owner override and exposes no submission route", async () => {
        await request(app).get(root + "?owner=other").expect(400);
        await request(app).post(root).send({ symptoms: {} }).expect(404);
        expect(getAICheckInForm).not.toHaveBeenCalled();
    });
    it("uses the existing typed consent error response", async () => {
        vi.mocked(getAICheckInForm).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        const r = await request(app).get(root).expect(403);
        expect(r.body).toMatchObject({ success: false, code: "CONSENT_REQUIRED" });
    });
    it.each([
        ["CHECK_IN_REQUIRED", 400], ["INVALID_CHECK_IN", 400], ["CHECK_IN_VERSION_CHANGED", 409],
        ["CHECK_IN_TARGET_CHANGED", 409], ["CHECK_IN_CONTEXT_CHANGED", 409], ["CHECK_IN_EXPIRED", 409],
        ["CHECK_IN_USED", 409], ["CHECK_IN_CONCERN", 422], ["CHECK_IN_UNCONFIRMED", 422],
        ["CHECK_IN_READINESS_DEFERRED", 422], ["CHECK_IN_UNAVAILABLE", 503], ["NO_UPCOMING_WORKOUT", 409],
    ] as const)("translates redacted safety status %s", async (code, status) => {
        vi.mocked(getAICheckInForm).mockRejectedValueOnce(new AISafetyError(code));
        const r = await request(app).get(root).expect(status);
        expect(r.body).toEqual({ success: false, code, message: expect.any(String) });
    });
});
