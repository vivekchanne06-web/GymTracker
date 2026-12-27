import Groq, { type ClientOptions } from "groq-sdk";

import {
    GROQ_MODEL, AIProviderError,
    type StructuredAIProvider,
    type StructuredAIRequest,
    type StructuredAIResult,
} from "./provider.ts";

import { buildBudgetedGroqRequest, assertReportedUsageWithinBudget } from "./tokenBudget.ts";
export { GROQ_MODEL } from "./provider.ts";
const GROQ_BASE_URL = "https://api.groq.com";
const DEFAULT_TIMEOUT_MS = 30_000;

function providerError(error: unknown): AIProviderError {
    if (error instanceof Groq.APIConnectionTimeoutError) {
        return new AIProviderError("TIMEOUT");
    }
    if (error instanceof Groq.APIError) {
        switch (error.status) {
            case 429:
                return new AIProviderError("RATE_LIMITED");
            case 401:
            case 403:
                return new AIProviderError("AUTHENTICATION_FAILED");
            case 400:
            case 404:
            case 422:
                return new AIProviderError("INVALID_REQUEST");
        }
    }
    return new AIProviderError("UNAVAILABLE");
}

function tokenCount(value: unknown): number | null {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
        ? value
        : null;
}

// Test-only transport injection allows exercising the actual SDK without a key,
// paid API calls, or external processing. Normal callers use defaults.
export function createGroqProvider(
    env: NodeJS.ProcessEnv = process.env,
    transport: Pick<ClientOptions, "fetch" | "timeout"> = {},
): StructuredAIProvider {
    const apiKey = env.GROQ_API_KEY?.trim();
    if (!apiKey) throw new AIProviderError("NOT_CONFIGURED");

    const client = new Groq({
        apiKey,
        // Pin the destination and avoid accidental GROQ_BASE_URL overrides.
        baseURL: GROQ_BASE_URL,
        timeout: transport.timeout ?? DEFAULT_TIMEOUT_MS,
        fetch: transport.fetch,
        fetchOptions: { redirect: "error" },
        maxRetries: 0, // The caller must own retry/idempotency policy.
        logLevel: "off", // Never log request payloads, credentials or responses.
    });

    return {
        async generateStructured(request: StructuredAIRequest): Promise<StructuredAIResult> {
            const { body, requestBudget } = buildBudgetedGroqRequest(request);
            const start = performance.now();
            const response = await client.chat.completions.create(body).catch((error: unknown) => {
                throw providerError(error);
            });

            const choice = response?.choices?.[0];
            const content = choice?.message?.content;
            if (
                response?.model !== GROQ_MODEL ||
                !Array.isArray(response.choices) ||
                response.choices.length !== 1 ||
                choice?.message?.role !== "assistant"
            ) {
                throw new AIProviderError("INVALID_RESPONSE");
            }
            if (choice.finish_reason === "length") throw new AIProviderError("COMPLETION_LIMIT_REACHED");
            if (
                choice.finish_reason !== "stop" ||
                typeof content !== "string" ||
                !content.trim()
            ) {
                throw new AIProviderError("INVALID_RESPONSE");
            }

            let output: unknown;
            try {
                output = JSON.parse(content);
            } catch {
                throw new AIProviderError("INVALID_RESPONSE");
            }
            if (!output || typeof output !== "object" || Array.isArray(output)) {
                throw new AIProviderError("INVALID_RESPONSE");
            }

            const usage = {
                inputTokens: tokenCount(response.usage?.prompt_tokens),
                outputTokens: tokenCount(response.usage?.completion_tokens),
                totalTokens: tokenCount(response.usage?.total_tokens),
            };
            assertReportedUsageWithinBudget(usage, requestBudget);
            return {
                provider: "groq",
                model: GROQ_MODEL,
                output, usage, requestBudget,
                latencyMs: Math.round(performance.now() - start),
            };
        },
    };
}
