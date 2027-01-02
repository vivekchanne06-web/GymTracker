import { describe, expect, it, vi } from "vitest";

import { createGroqProvider, GROQ_MODEL } from "../../services/ai/groq.provider.ts";
import { buildBudgetedGroqRequest, AI_REQUEST_BUDGET } from "../../services/ai/tokenBudget.ts";
import { AIProviderError, type StructuredAIRequest } from "../../services/ai/provider.ts";

const testKey = "synthetic-key-not-a-real-credential";
const testContext = JSON.stringify({ exercise: "synthetic exercise", reps: 8 });
const request: StructuredAIRequest = {
    systemPrompt: "Return a synthetic test object.",
    context: testContext,
    schemaName: "synthetic_test",
    schema: {
        type: "object",
        properties: { example: { type: "string" } },
        required: ["example"],
        additionalProperties: false,
    },
    maxCompletionTokens: 200,
};

function completion(content: unknown = '{"example":"test"}', finishReason = "stop") {
    return {
        id: "fake-completion",
        object: "chat.completion",
        created: 1,
        model: GROQ_MODEL,
        choices: [{ index: 0, finish_reason: finishReason, message: { role: "assistant", content } }],
        usage: { prompt_tokens: 20, completion_tokens: 7, total_tokens: 27 },
    };
}

function mockedProvider(body: unknown, status = 200) {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
        Response.json(body, { status })
    );
    const provider = createGroqProvider({ GROQ_API_KEY: testKey }, { fetch });
    return { provider, fetch };
}

describe("Groq structured output provider", () => {
    it("requires a backend key without attempting a provider call", () => {
        const fetch = vi.fn<typeof globalThis.fetch>();
        expect(() => createGroqProvider({}, { fetch })).toThrow(AIProviderError);
        expect(() => createGroqProvider({ GROQ_API_KEY: "  " }, { fetch }))
            .toThrow("AI recommendations are not configured.");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("uses the approved model with strict schema, one request, and token/latency metadata", async () => {
        const { provider, fetch } = mockedProvider(completion());

        const result = await provider.generateStructured(request);
        expect(fetch).toHaveBeenCalledTimes(1);
        const [url, init] = fetch.mock.calls[0];
        expect(String(url)).toBe("https://api.groq.com/openai/v1/chat/completions");
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer " + testKey);
        expect(init?.redirect).toBe("error");
        expect(JSON.parse(String(init?.body))).toEqual({
            model: GROQ_MODEL,
            messages: [
                { role: "system", content: request.systemPrompt },
                { role: "user", content: testContext },
            ],
            response_format: {
                type: "json_schema",
                json_schema: {
                    name: request.schemaName,
                    strict: true,
                    schema: request.schema,
                },
            },
            max_completion_tokens: 200,
            reasoning_effort: AI_REQUEST_BUDGET.reasoningEffort,
            include_reasoning: false,
            stream: false,
        });
        expect(result).toEqual({
            provider: "groq",
            model: GROQ_MODEL,
            output: { example: "test" },
            usage: { inputTokens: 20, outputTokens: 7, totalTokens: 27 },
            requestBudget: buildBudgetedGroqRequest(request).requestBudget,
            latencyMs: expect.any(Number),
        });
        expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it("does not invent usage when the provider omits or corrupts token counts", async () => {
        const unknownUsage = mockedProvider({ ...completion(), usage: undefined });
        expect((await unknownUsage.provider.generateStructured(request)).usage).toEqual({
            inputTokens: null, outputTokens: null, totalTokens: null,
        });
        const invalidUsage = mockedProvider({
            ...completion(),
            usage: { prompt_tokens: -1, completion_tokens: 0, total_tokens: "bad" },
        });
        expect((await invalidUsage.provider.generateStructured(request)).usage).toEqual({
            inputTokens: null, outputTokens: 0, totalTokens: null,
        });
    });

    it.each([
        { systemPrompt: "" },
        { context: " " },
        { schemaName: "bad name" },
        { schema: { type: "array" } },
        { maxCompletionTokens: 0 },
        { maxCompletionTokens: 65_537 },
        { maxCompletionTokens: 1.5 },
    ])("rejects invalid transport input before inference (%j)", async (overrides) => {
        const { provider, fetch } = mockedProvider(completion());
        await expect(provider.generateStructured({ ...request, ...overrides }))
            .rejects.toMatchObject({ code: "INVALID_REQUEST" });
        expect(fetch).not.toHaveBeenCalled();
    });

    it("refuses a provider-valid but application-over-budget completion cap before network access", async () => {
        const { provider, fetch } = mockedProvider(completion());
        await expect(provider.generateStructured({ ...request, maxCompletionTokens: AI_REQUEST_BUDGET.maxCompletionTokens + 1 }))
            .rejects.toMatchObject({ code: "REQUEST_BUDGET_EXCEEDED" });
        expect(fetch).not.toHaveBeenCalled();
    });

    it("refuses oversized prompt, schema or context before network access", async () => {
        const { provider, fetch } = mockedProvider(completion());
        const big = "x".repeat(AI_REQUEST_BUDGET.maxInputTokens);
        for (const override of [{ context: big }, { systemPrompt: big }, { schema: { type: "object", description: big } }]) {
            await expect(provider.generateStructured({ ...request, ...override })).rejects.toMatchObject({ code: "REQUEST_BUDGET_EXCEEDED" });
        }
        expect(fetch).not.toHaveBeenCalled();
    });
    it("rejects incomplete responses on length exhaustion without retrying or accepting partial JSON", async () => {
        const { provider, fetch } = mockedProvider(completion('{"example":"test"}', "length"));
        await expect(provider.generateStructured(request)).rejects.toMatchObject({ code: "COMPLETION_LIMIT_REACHED" });
        expect(fetch).toHaveBeenCalledTimes(1);
    });
    it.each([
        { prompt_tokens: AI_REQUEST_BUDGET.maxInputTokens + 1, completion_tokens: 10, total_tokens: 20 },
        { prompt_tokens: 20, completion_tokens: request.maxCompletionTokens + 1, total_tokens: 20 },
        { prompt_tokens: 20, completion_tokens: 10, total_tokens: AI_REQUEST_BUDGET.maxTotalTokens + 1 },
    ])("discards over-budget reported usage even if JSON is otherwise valid", async usage => {
        const { provider, fetch } = mockedProvider({ ...completion(), usage });
        await expect(provider.generateStructured(request)).rejects.toMatchObject({ code: "USAGE_BUDGET_EXCEEDED" });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([
        completion(null),
        completion(" "),
        completion("{incomplete"),
        completion("[]"),
        completion("null"),
        completion("42"),
        completion('{"example":"test"}', "tool_calls"),
        { ...completion(), model: "unexpected-model" },
        { ...completion(), choices: [] },
        { ...completion(), choices: { 0: completion().choices[0], length: 1 } },
        { ...completion(), choices: [{ ...completion().choices[0], message: { role: "user", content: "{}" } }] },
        { ...completion(), choices: [...completion().choices, ...completion().choices] },
        null,
    ])("rejects invalid, incomplete or unexpected responses (%j)", async (body) => {
        const { provider, fetch } = mockedProvider(body);
        await expect(provider.generateStructured(request)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([
        [400, "INVALID_REQUEST"],
        [401, "AUTHENTICATION_FAILED"],
        [403, "AUTHENTICATION_FAILED"],
        [404, "INVALID_REQUEST"],
        [422, "INVALID_REQUEST"],
        [429, "RATE_LIMITED"],
        [500, "UNAVAILABLE"],
        [503, "UNAVAILABLE"],
    ])("sanitizes HTTP %i into %s without retrying", async (status, code) => {
        const { provider, fetch } = mockedProvider({
            error: { message: `sensitive upstream string: ${testKey}, ${testContext}` },
        }, Number(status));
        const operation = provider.generateStructured(request);

        await expect(operation).rejects.toMatchObject({ code, name: "AIProviderError" });
        const error = await operation.catch((cause: unknown) => cause);
        expect(String(error)).not.toContain(testKey);
        expect(String(error)).not.toContain(testContext);
        expect(error).not.toHaveProperty("cause");
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("sanitizes connection failures without retrying", async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => { throw new Error(testContext); });
        const provider = createGroqProvider({ GROQ_API_KEY: testKey }, { fetch });
        await expect(provider.generateStructured(request)).rejects.toMatchObject({ code: "UNAVAILABLE" });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("times out a stalled request without retrying", async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async (_url, init) =>
            new Promise<Response>((_resolve, reject) => {
                const signal = init?.signal;
                if (signal?.aborted) reject(signal.reason);
                else signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
            })
        );
        const provider = createGroqProvider({ GROQ_API_KEY: testKey }, { fetch, timeout: 25 });
        await expect(provider.generateStructured(request)).rejects.toMatchObject({ code: "TIMEOUT" });
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
