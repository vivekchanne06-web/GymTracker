import { GROQ_MODEL, AIProviderError, type AIRequestBudget, type AIUsage, type StructuredAIRequest } from "./provider.ts";

// Published model limits (Groq model card), not account-specific rate limits.
// https://console.groq.com/docs/model/openai/gpt-oss-120b
export const GROQ_MODEL_LIMITS = Object.freeze({
    contextTokens: 131_072,
    completionTokens: 65_536,
});

// Fixed, server-owned application policy. The whole approved context is kept
// or rejected. These are per-request limits, not a monetary or TPM quota.
export const AI_REQUEST_BUDGET = Object.freeze({
    version: "whole-workout-budget-v2-free",
    maxInputTokens: 81_920,
    maxCompletionTokens: 4_096,
    maxTotalTokens: 86_016,
    reservedOverheadTokens: 4_096,
    reasoningEffort: "low" as const,
});

// The exact wire body includes the system/user messages, schema, schema name,
// escaping, and all protocol options. Using one UTF-8 byte per possible input
// token plus reserve deliberately overestimates byte-level tokenization for
// ordinary text. This is a local conservative proxy, NOT Groq's tokenizer or
// a guarantee about hidden server-side formatting. No data is transmitted for
// counting, and no client-declared size, context mutation or token heuristics.
export function buildBudgetedGroqRequest(request: StructuredAIRequest) {
    if (!request || typeof request.systemPrompt !== "string" || !request.systemPrompt.trim() ||
        typeof request.context !== "string" || !request.context.trim() ||
        typeof request.schemaName !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(request.schemaName) ||
        !request.schema || request.schema.type !== "object" ||
        !Number.isSafeInteger(request.maxCompletionTokens) || request.maxCompletionTokens < 1 ||
        request.maxCompletionTokens > GROQ_MODEL_LIMITS.completionTokens) {
        throw new AIProviderError("INVALID_REQUEST");
    }
    const body = {
        model: GROQ_MODEL,
        messages: [
            { role: "system" as const, content: request.systemPrompt },
            { role: "user" as const, content: request.context },
        ],
        response_format: {
            type: "json_schema" as const,
            json_schema: { name: request.schemaName, strict: true, schema: request.schema },
        },
        max_completion_tokens: request.maxCompletionTokens,
        reasoning_effort: AI_REQUEST_BUDGET.reasoningEffort,
        include_reasoning: false,
        stream: false as const,
    };
    let serialized: string;
    try {
        serialized = JSON.stringify(body);
    } catch {
        // Redact even serialization errors (e.g. cyclic/private payloads).
        throw new AIProviderError("INVALID_REQUEST");
    }
    const requestBytes = Buffer.byteLength(serialized, "utf8");
    const estimatedInputTokens = requestBytes + AI_REQUEST_BUDGET.reservedOverheadTokens;
    const estimatedTotalTokens = estimatedInputTokens + request.maxCompletionTokens;
    if (request.maxCompletionTokens > AI_REQUEST_BUDGET.maxCompletionTokens ||
        estimatedInputTokens > AI_REQUEST_BUDGET.maxInputTokens ||
        estimatedTotalTokens > AI_REQUEST_BUDGET.maxTotalTokens ||
        estimatedTotalTokens > GROQ_MODEL_LIMITS.contextTokens) {
        throw new AIProviderError("REQUEST_BUDGET_EXCEEDED");
    }
    const requestBudget: AIRequestBudget = {
        version: AI_REQUEST_BUDGET.version,
        requestBytes,
        reservedOverheadTokens: AI_REQUEST_BUDGET.reservedOverheadTokens,
        estimatedInputTokens,
        maxInputTokens: AI_REQUEST_BUDGET.maxInputTokens,
        maxCompletionTokens: request.maxCompletionTokens,
        estimatedTotalTokens,
        maxTotalTokens: Math.min(AI_REQUEST_BUDGET.maxTotalTokens, AI_REQUEST_BUDGET.maxInputTokens + request.maxCompletionTokens),
    };
    // Send exactly the counted JSON content, avoiding mutable schema aliases.
    return { body: JSON.parse(serialized) as typeof body, requestBudget };
}

// Provider usage is evidence, not a fabricated estimate. Missing usage
// remains unknown. If reported usage breaches a cap, discard the response;
// neither this check nor the estimate can undo already incurred usage.
export function assertReportedUsageWithinBudget(usage: AIUsage, budget: AIRequestBudget) {
    if ((usage.inputTokens !== null && usage.inputTokens > budget.maxInputTokens) ||
        (usage.outputTokens !== null && usage.outputTokens > budget.maxCompletionTokens) ||
        (usage.totalTokens !== null && usage.totalTokens > budget.maxTotalTokens)) {
        throw new AIProviderError("USAGE_BUDGET_EXCEEDED");
    }
}
