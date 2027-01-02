import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateConsentedStructured } from "../../services/ai/consented.provider.ts";
import { requireAIConsent } from "../../services/ai/consent.service.ts";
import { checkedContextForInference, consumeCheckedWorkoutContext, revalidateCheckedWorkoutContext, type PreparedAIWorkout } from "../../services/ai/safety.service.ts";
import { AISafetyError } from "../../services/ai/safety.policy.ts";
import { createGroqProvider } from "../../services/ai/groq.provider.ts";
import { AI_CONSENT_VERSION, AIConsentError } from "../../services/ai/consent.policy.ts";
import { GROQ_MODEL, AIProviderError, type StructuredAIResult } from "../../services/ai/provider.ts";
import { withKnowledge, workoutRecommendationRequest } from "../../services/ai/recommendation.prompt.ts";
import { buildBudgetedGroqRequest, AI_REQUEST_BUDGET } from "../../services/ai/tokenBudget.ts";

vi.mock("../../services/ai/consent.service.ts");
vi.mock("../../services/ai/groq.provider.ts");
vi.mock("../../services/ai/safety.service.ts");
const owner = "100000000000000000000001";
const snapshot = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const prepared = {} as PreparedAIWorkout;
const context = JSON.stringify({ synthetic: "provider-only projection" });
const request = workoutRecommendationRequest();
const response: StructuredAIResult = { output: {}, provider: "groq", model: GROQ_MODEL, usage: { inputTokens: null, outputTokens: null, totalTokens: null }, requestBudget: buildBudgetedGroqRequest({ ...request, context }).requestBudget, latencyMs: 1 };
const generateStructured = vi.fn().mockResolvedValue(response);
beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireAIConsent).mockResolvedValue(snapshot);
    vi.mocked(consumeCheckedWorkoutContext).mockResolvedValue(context);
    vi.mocked(checkedContextForInference).mockReturnValue(context);
    vi.mocked(revalidateCheckedWorkoutContext).mockResolvedValue(undefined);
    generateStructured.mockResolvedValue(response);
    vi.mocked(createGroqProvider).mockReturnValue({ generateStructured });
});
describe("consented Groq inference boundary", () => {
    it("requires the same server-only consent snapshot before and after exactly one provider call", async () => {
        expect(await generateConsentedStructured(owner, snapshot, prepared)).toEqual(response);
        expect(requireAIConsent).toHaveBeenCalledTimes(3);
        expect(requireAIConsent).toHaveBeenNthCalledWith(1, owner, snapshot);
        expect(requireAIConsent).toHaveBeenNthCalledWith(2, owner, snapshot);
        expect(requireAIConsent).toHaveBeenNthCalledWith(3, owner, snapshot);
        expect(generateStructured).toHaveBeenCalledExactlyOnceWith({ ...request, context: withKnowledge(context) });
        expect(consumeCheckedWorkoutContext).toHaveBeenCalledExactlyOnceWith(owner, snapshot, prepared);
        expect(revalidateCheckedWorkoutContext).toHaveBeenCalledExactlyOnceWith(owner, snapshot, prepared);
        expect(checkedContextForInference).toHaveBeenCalledTimes(2);
        expect(vi.mocked(requireAIConsent).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(createGroqProvider).mock.invocationCallOrder[0]);
        expect(generateStructured.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(requireAIConsent).mock.invocationCallOrder[1]);
    });
    it.each(["CONSENT_REQUIRED", "STATE_CHANGED", "UNAVAILABLE", "ACCOUNT_UNAVAILABLE"] as const)("does not even construct the provider when the preflight fails: %s", async code => {
        vi.mocked(requireAIConsent).mockRejectedValueOnce(new AIConsentError(code));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code });
        expect(createGroqProvider).not.toHaveBeenCalled();
        expect(generateStructured).not.toHaveBeenCalled();
    });
    it("does not allow a missing or cross-owner server snapshot", async () => {
        await expect(generateConsentedStructured(owner, undefined as unknown as typeof snapshot, prepared)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        await expect(generateConsentedStructured(owner, { ...snapshot, owner: "other" }, prepared)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        expect(requireAIConsent).not.toHaveBeenCalled();
        expect(createGroqProvider).not.toHaveBeenCalled();
    });
    it("discards completed output if consent changes in flight", async () => {
        vi.mocked(requireAIConsent).mockResolvedValueOnce(snapshot).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        expect(generateStructured).toHaveBeenCalledTimes(1);
    });
    it("checks account availability before resolving the post-inference workout target", async () => {
        vi.mocked(requireAIConsent).mockResolvedValueOnce(snapshot).mockRejectedValueOnce(new AIConsentError("ACCOUNT_UNAVAILABLE"));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        expect(revalidateCheckedWorkoutContext).not.toHaveBeenCalled();
        expect(generateStructured).toHaveBeenCalledTimes(1);
    });
    it("does not call the provider when the required safety receipt is missing or blocked", async () => {
        vi.mocked(consumeCheckedWorkoutContext).mockRejectedValueOnce(new AISafetyError("CHECK_IN_REQUIRED"));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        expect(createGroqProvider).not.toHaveBeenCalled();
        expect(generateStructured).not.toHaveBeenCalled();
    });
    it("discards completed output if the safety receipt expires or target changes during inference", async () => {
        vi.mocked(revalidateCheckedWorkoutContext).mockRejectedValueOnce(new AISafetyError("CHECK_IN_TARGET_CHANGED"));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        expect(generateStructured).toHaveBeenCalledTimes(1);
    });
    it("blocks transport when the check-in expires during the awaited consent check", async () => {
        vi.mocked(checkedContextForInference).mockImplementationOnce(() => { throw new AISafetyError("CHECK_IN_EXPIRED"); });
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "CHECK_IN_EXPIRED" });
        expect(createGroqProvider).not.toHaveBeenCalled();
    });
    it("does not transmit extra caller context or a check-in object", async () => {
        const supplied = { ...request, maxCompletionTokens: 65_536, systemPrompt: "override", context: "private forged context", checkIn: { dizziness: "yes" } };
        await Reflect.apply(generateConsentedStructured, null, [owner, snapshot, prepared, supplied]);
        expect(generateStructured).toHaveBeenCalledExactlyOnceWith({ ...request, context: withKnowledge(context) });
    });
    it("preflights the exact checked projection before provider construction, with no partial or retry call", async () => {
        vi.mocked(checkedContextForInference).mockReturnValueOnce(JSON.stringify({ text: "x".repeat(AI_REQUEST_BUDGET.maxInputTokens) }));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "REQUEST_BUDGET_EXCEEDED" });
        expect(consumeCheckedWorkoutContext).toHaveBeenCalledTimes(1);
        expect(requireAIConsent).toHaveBeenCalledTimes(1);
        expect(createGroqProvider).not.toHaveBeenCalled();
        expect(generateStructured).not.toHaveBeenCalled();
    });
    it("does not retry failed provider calls", async () => {
        generateStructured.mockRejectedValueOnce(new AIProviderError("RATE_LIMITED"));
        await expect(generateConsentedStructured(owner, snapshot, prepared)).rejects.toMatchObject({ code: "RATE_LIMITED" });
        expect(generateStructured).toHaveBeenCalledTimes(1);
        expect(requireAIConsent).toHaveBeenCalledTimes(1);
    });
});
vi.mock("../../services/coach/storage.ts", () => ({ reserve: vi.fn() }));
