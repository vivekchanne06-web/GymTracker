import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateConsentedStructured } from "../../services/ai/consented.provider.ts";
import { requireAIConsent } from "../../services/ai/consent.service.ts";
import { createGroqProvider } from "../../services/ai/groq.provider.ts";
import { AI_CONSENT_VERSION, AIConsentError } from "../../services/ai/consent.policy.ts";
import { GROQ_MODEL, AIProviderError, type StructuredAIRequest, type StructuredAIResult } from "../../services/ai/provider.ts";

vi.mock("../../services/ai/consent.service.ts");
vi.mock("../../services/ai/groq.provider.ts");
const owner = "100000000000000000000001";
const snapshot = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const request: StructuredAIRequest = { systemPrompt: "Synthetic", context: "Synthetic", schemaName: "synthetic", schema: { type: "object" }, maxCompletionTokens: 20 };
const response: StructuredAIResult = { output: {}, provider: "groq", model: GROQ_MODEL, usage: { inputTokens: null, outputTokens: null, totalTokens: null }, latencyMs: 1 };
const generateStructured = vi.fn().mockResolvedValue(response);
beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireAIConsent).mockResolvedValue(snapshot);
    generateStructured.mockResolvedValue(response);
    vi.mocked(createGroqProvider).mockReturnValue({ generateStructured });
});
describe("consented Groq inference boundary", () => {
    it("requires the same server-only consent snapshot before and after exactly one provider call", async () => {
        expect(await generateConsentedStructured(owner, snapshot, request)).toEqual(response);
        expect(requireAIConsent).toHaveBeenCalledTimes(2);
        expect(requireAIConsent).toHaveBeenNthCalledWith(1, owner, snapshot);
        expect(requireAIConsent).toHaveBeenNthCalledWith(2, owner, snapshot);
        expect(generateStructured).toHaveBeenCalledExactlyOnceWith(request);
        expect(vi.mocked(requireAIConsent).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(createGroqProvider).mock.invocationCallOrder[0]);
        expect(generateStructured.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(requireAIConsent).mock.invocationCallOrder[1]);
    });
    it.each(["CONSENT_REQUIRED", "STATE_CHANGED", "UNAVAILABLE", "ACCOUNT_UNAVAILABLE"] as const)("does not even construct the provider when the preflight fails: %s", async code => {
        vi.mocked(requireAIConsent).mockRejectedValueOnce(new AIConsentError(code));
        await expect(generateConsentedStructured(owner, snapshot, request)).rejects.toMatchObject({ code });
        expect(createGroqProvider).not.toHaveBeenCalled();
        expect(generateStructured).not.toHaveBeenCalled();
    });
    it("does not allow a missing or cross-owner server snapshot", async () => {
        await expect(generateConsentedStructured(owner, undefined as unknown as typeof snapshot, request)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        await expect(generateConsentedStructured(owner, { ...snapshot, owner: "other" }, request)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        expect(requireAIConsent).not.toHaveBeenCalled();
        expect(createGroqProvider).not.toHaveBeenCalled();
    });
    it("discards completed output if consent changes in flight", async () => {
        vi.mocked(requireAIConsent).mockResolvedValueOnce(snapshot).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        await expect(generateConsentedStructured(owner, snapshot, request)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect(generateStructured).toHaveBeenCalledTimes(1);
    });
    it("does not retry failed provider calls", async () => {
        generateStructured.mockRejectedValueOnce(new AIProviderError("RATE_LIMITED"));
        await expect(generateConsentedStructured(owner, snapshot, request)).rejects.toMatchObject({ code: "RATE_LIMITED" });
        expect(generateStructured).toHaveBeenCalledTimes(1);
        expect(requireAIConsent).toHaveBeenCalledTimes(1);
    });
});
