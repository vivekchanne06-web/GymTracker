import { generateConsentedStructured } from "./consented.provider.ts";
import { RECOMMENDATION_PROMPT_VERSION } from "./recommendation.prompt.ts";
import { validateRecommendationSemantics, RECOMMENDATION_POLICY_VERSION } from "./recommendation.semantic.ts";
import type { AIConsentSnapshot } from "./consent.service.ts";
import type { PreparedAIWorkout } from "./safety.service.ts";

// Internal recommendation-only boundary. The orchestrator acquires the
// checked context; the inference boundary owns the fixed budget. No caller-provided
// prompt/schema/context and no raw provider prose or output escapes this path.
export async function generateValidatedWorkoutRecommendation(
    owner: string, consent: AIConsentSnapshot, prepared: PreparedAIWorkout,
) {
    const result = await generateConsentedStructured(owner, consent, prepared);
    return {
        provider: result.provider, model: result.model, usage: result.usage, requestBudget: result.requestBudget, latencyMs: result.latencyMs,
        promptVersion: RECOMMENDATION_PROMPT_VERSION, policyVersion: RECOMMENDATION_POLICY_VERSION,
        recommendation: validateRecommendationSemantics(result.output, prepared),
    };
}
