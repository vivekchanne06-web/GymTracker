import { describe, expect, it } from "vitest";
import { AI_REQUEST_BUDGET as P, GROQ_MODEL_LIMITS, buildBudgetedGroqRequest, assertReportedUsageWithinBudget } from "../../services/ai/tokenBudget.ts";
import { workoutRecommendationRequest } from "../../services/ai/recommendation.prompt.ts";
import { AI_CONTEXT_LIMITS } from "../../services/ai/context.builder.ts";
import { GROQ_MODEL, type StructuredAIRequest } from "../../services/ai/provider.ts";

const request = (context: string = "{}") => ({ ...workoutRecommendationRequest(), context });

describe("fixed whole-workout Groq request budget", () => {
    it("keeps fixed app limits within the documented model context and completion limits", () => {
        expect(P.maxInputTokens + P.maxCompletionTokens).toBe(P.maxTotalTokens);
        expect(P.maxTotalTokens).toBeLessThan(GROQ_MODEL_LIMITS.contextTokens);
        expect(P.maxCompletionTokens).toBeLessThan(GROQ_MODEL_LIMITS.completionTokens);
        expect(Object.isFrozen(P)).toBe(true);
        expect(workoutRecommendationRequest().maxCompletionTokens).toBe(P.maxCompletionTokens);
    });
    it("counts all exact serialized fields incl. prompt, schema, UTF-8 escaping and completion reservation, not only context characters", () => {
        const context = JSON.stringify({ sample: 'Synthetic "quotes" \n हिंदी 🏋️' });
        const { body, requestBudget: b } = buildBudgetedGroqRequest(request(context));
        expect(body.model).toBe(GROQ_MODEL);
        expect(body.messages).toEqual([
            { role: "system", content: workoutRecommendationRequest().systemPrompt },
            { role: "user", content: context },
        ]);
        expect(body.response_format).toMatchObject({ type: "json_schema", json_schema: { schema: workoutRecommendationRequest().schema, strict: true } });
        expect(b.requestBytes).toBe(Buffer.byteLength(JSON.stringify(body), "utf8"));
        expect(b.requestBytes).toBeGreaterThan(JSON.stringify(body).length);
        expect(b.estimatedInputTokens).toBe(b.requestBytes + P.reservedOverheadTokens);
        expect(b.estimatedTotalTokens).toBe(b.estimatedInputTokens + P.maxCompletionTokens);
        expect(b).toMatchObject({ version: P.version, maxInputTokens: P.maxInputTokens, maxCompletionTokens: P.maxCompletionTokens, maxTotalTokens: P.maxTotalTokens });
        expect(body.reasoning_effort).toBe(P.reasoningEffort);
        expect(body.include_reasoning).toBe(false);
        expect(body.stream).toBe(false);
    });
    it("accepts the exact input boundary and rejects the next byte", () => {
        const baseline = buildBudgetedGroqRequest(request("x")).requestBudget;
        const bytes = P.maxInputTokens - baseline.estimatedInputTokens + 1;
        const at = buildBudgetedGroqRequest(request("x".repeat(bytes)));
        expect(at.requestBudget.estimatedInputTokens).toBe(P.maxInputTokens);
        expect(at.requestBudget.estimatedTotalTokens).toBe(P.maxTotalTokens);
        expect(() => buildBudgetedGroqRequest(request("x".repeat(bytes + 1)))).toThrow(expect.objectContaining({ code: "REQUEST_BUDGET_EXCEEDED" }));
    });
    it("rejects over-budget multi-byte input even when its character count appears small", () => {
        const baseline = buildBudgetedGroqRequest(request("x")).requestBudget.estimatedInputTokens - 1;
        const remaining = P.maxInputTokens - baseline;
        const text = "界".repeat(Math.floor(remaining / 3) + 1);
        expect(text.length).toBeLessThan(remaining);
        expect(() => buildBudgetedGroqRequest(request(text))).toThrow(expect.objectContaining({ code: "REQUEST_BUDGET_EXCEEDED" }));
    });
    it("preserves a context at the existing 64 KiB raw guard when the complete request fits", () => {
        const prefix = '{"text":"', suffix = '"}';
        const context = prefix + "x".repeat(AI_CONTEXT_LIMITS.bytes - prefix.length - suffix.length) + suffix;
        expect(Buffer.byteLength(context)).toBe(AI_CONTEXT_LIMITS.bytes);
        const { body } = buildBudgetedGroqRequest(request(context));
        expect(body.messages[1].content).toBe(context);
    });
    it("counts JSON escaping and rejects a context within raw-byte limit when full wire body exceeds the input budget", () => {
        const context = JSON.stringify({ x: '"'.repeat(Math.floor((AI_CONTEXT_LIMITS.bytes - 10) / 2)) });
        expect(Buffer.byteLength(context)).toBeLessThanOrEqual(AI_CONTEXT_LIMITS.bytes);
        expect(() => buildBudgetedGroqRequest(request(context))).toThrow(expect.objectContaining({ code: "REQUEST_BUDGET_EXCEEDED" }));
    });
    it("rejects private serialization failures without exposing causes or request contents", () => {
        const schema: Record<string, unknown> = { type: "object", description: "private synthetic text" };
        schema.cycle = schema;
        try {
            buildBudgetedGroqRequest({ ...request(), schema });
            throw new Error("Expected rejection");
        } catch (e) {
            expect(e).toMatchObject({ code: "INVALID_REQUEST", name: "AIProviderError" });
            expect(String(e)).not.toContain("private synthetic");
            expect(e).not.toHaveProperty("cause");
        }
    });
    it.each([
        null, { systemPrompt: 123 }, { context: null }, { schemaName: 12 }, { schema: null },
        { maxCompletionTokens: Number.NaN }, { maxCompletionTokens: -1 }, { maxCompletionTokens: GROQ_MODEL_LIMITS.completionTokens + 1 },
    ])("rejects invalid request shape/cap (%#)", override => {
        const input = override === null ? null : { ...request(), ...override };
        expect(() => buildBudgetedGroqRequest(input as StructuredAIRequest)).toThrow(expect.objectContaining({ code: "INVALID_REQUEST" }));
    });
    it("never invents provider token usage; accepts missing usage and exact reported cap, rejects above requested cap", () => {
        const b = buildBudgetedGroqRequest(request()).requestBudget;
        expect(() => assertReportedUsageWithinBudget({ inputTokens: null, outputTokens: null, totalTokens: null }, b)).not.toThrow();
        expect(() => assertReportedUsageWithinBudget({ inputTokens: b.maxInputTokens, outputTokens: b.maxCompletionTokens, totalTokens: b.maxTotalTokens }, b)).not.toThrow();
        expect(() => assertReportedUsageWithinBudget({ inputTokens: null, outputTokens: b.maxCompletionTokens + 1, totalTokens: null }, b))
            .toThrow(expect.objectContaining({ code: "USAGE_BUDGET_EXCEEDED" }));
    });
});
