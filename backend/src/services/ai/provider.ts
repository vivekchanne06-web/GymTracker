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

export interface StructuredAIResult {
    provider: string;
    model: string;
    // Parsed JSON is still untrusted. Validate it against the application schema
    // and workout-specific constraints before storing or displaying it.
    output: unknown;
    usage: AIUsage;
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
    | "INVALID_RESPONSE";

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
};

export class AIProviderError extends Error {
    constructor(readonly code: AIProviderErrorCode) {
        super(messages[code]);
        this.name = "AIProviderError";
    }
}
