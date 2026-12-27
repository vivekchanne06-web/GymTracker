export const GROQ_MODEL = "openai/gpt-oss-120b";

// Internal transport contract. The recommendation service owns context selection,
// consent, the prompt, and semantic validation. Providers never query user data.
export interface StructuredAIRequest {
    systemPrompt: string;
    context: string;
    schemaName: string;
    schema: Record<string, unknown>;
    maxCompletionTokens: number;
}

export interface AIUsage {
    inputTokens: number | null;
    outputTokens: number | null;
    totalTokens: number | null;
}

// Local estimate only; provider usage below remains independently reported.
export interface AIRequestBudget {
    version: string;
    requestBytes: number;
    reservedOverheadTokens: number;
    estimatedInputTokens: number;
    maxInputTokens: number;
    maxCompletionTokens: number;
    estimatedTotalTokens: number;
    maxTotalTokens: number;
}

export interface StructuredAIResult {
    provider: string;
    model: string;
    // Parsed JSON is still untrusted. Validate it against the application schema
    // and workout-specific constraints before storing or displaying it.
    output: unknown;
    usage: AIUsage;
    requestBudget: AIRequestBudget;
    latencyMs: number;
}

export interface StructuredAIProvider {
    generateStructured(request: StructuredAIRequest): Promise<StructuredAIResult>;
}

export type AIProviderErrorCode =
    | "NOT_CONFIGURED"
    | "INVALID_REQUEST"
    | "AUTHENTICATION_FAILED"
    | "RATE_LIMITED"
    | "TIMEOUT"
    | "UNAVAILABLE"
    | "INVALID_RESPONSE"
    | "REQUEST_BUDGET_EXCEEDED"
    | "COMPLETION_LIMIT_REACHED"
    | "USAGE_BUDGET_EXCEEDED";

// Do not retain a vendor error, request body or raw response as the error cause:
// these can contain private fitness data or credentials.
const messages: Record<AIProviderErrorCode, string> = {
    NOT_CONFIGURED: "AI recommendations are not configured.",
    INVALID_REQUEST: "The AI request could not be processed.",
    AUTHENTICATION_FAILED: "The AI provider is not authorized.",
    RATE_LIMITED: "The AI provider is temporarily rate limited.",
    TIMEOUT: "The AI provider did not respond in time.",
    UNAVAILABLE: "The AI provider is temporarily unavailable.",
    INVALID_RESPONSE: "The AI provider returned an unusable response.",
    REQUEST_BUDGET_EXCEEDED: "The complete workout exceeds the AI request budget. Continue manually.",
    COMPLETION_LIMIT_REACHED: "The AI could not finish the workout within the response budget. Continue manually.",
    USAGE_BUDGET_EXCEEDED: "The AI response exceeded the configured usage budget. Continue manually.",
};

export class AIProviderError extends Error {
    constructor(readonly code: AIProviderErrorCode) {
        super(messages[code]);
        this.name = "AIProviderError";
    }
}
