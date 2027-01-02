import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import aiRoutes from "../../routes/ai.routes.ts";
import { errorHandler } from "../../middleware/error.middleware.ts";
import { AIConsentError, AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import { getAIConsent, grantAIConsent, revokeAIConsent } from "../../services/ai/consent.service.ts";

vi.mock("../../services/ai/consent.service.ts");
const owner = "100000000000000000000001";
const root = "/api/ai/consent";
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
    // The real application supplies req.auth after authentication; this isolated
    // test exercises only HTTP routing and consent-specific error translation.
    req.auth = { userId: owner, sessionId: "synthetic-session", role: "user", expiresAt: new Date() } as NonNullable<typeof req.auth>;
    next();
});
app.use("/api/ai", aiRoutes);
app.use(errorHandler);

const data = { disclosure: { version: AI_CONSENT_VERSION }, state: { enabled: false } };
beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getAIConsent).mockResolvedValue(data as Awaited<ReturnType<typeof getAIConsent>>);
    vi.mocked(grantAIConsent).mockResolvedValue(data as Awaited<ReturnType<typeof grantAIConsent>>);
    vi.mocked(revokeAIConsent).mockResolvedValue(data as Awaited<ReturnType<typeof revokeAIConsent>>);
});
describe("AI consent route boundary", () => {
    it("reads, grants and revokes only the server-authenticated owner", async () => {
        const input = { accepted: true, disclosureVersion: AI_CONSENT_VERSION, expectedRevision: 0 };
        await request(app).get(root).expect(200, { success: true, data });
        await request(app).put(root).send(input).expect(200, { success: true, data });
        await request(app).delete(root).expect(200, { success: true, data });
        expect(getAIConsent).toHaveBeenCalledWith(owner);
        expect(grantAIConsent).toHaveBeenCalledWith(owner, input);
        expect(revokeAIConsent).toHaveBeenCalledWith(owner);
    });
    it("allows an empty revoke JSON object and rejects a query or payload owner override", async () => {
        await request(app).get(root + "?owner=other").expect(400);
        await request(app).delete(root).send({ owner: "other" }).expect(400);
        await request(app).delete(root).send([]).expect(400);
        expect(getAIConsent).not.toHaveBeenCalled();
        expect(revokeAIConsent).not.toHaveBeenCalled();
        await request(app).delete(root).send({}).expect(200);
        expect(revokeAIConsent).toHaveBeenCalledTimes(1);
    });
    it.each([
        ["INVALID_INPUT", 400], ["VERSION_MISMATCH", 409], ["STATE_CHANGED", 409], ["CONSENT_REQUIRED", 403],
        ["ACCOUNT_UNAVAILABLE", 403], ["UNAVAILABLE", 503],
    ] as const)("returns a redacted typed error %s", async (code, status) => {
        vi.mocked(getAIConsent).mockRejectedValueOnce(new AIConsentError(code));
        const res = await request(app).get(root).expect(status);
        expect(res.body).toEqual({ success: false, code, message: expect.any(String) });
    });
});
