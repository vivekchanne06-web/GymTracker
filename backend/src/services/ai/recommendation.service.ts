import { generateConsentedStructured } from "./consented.provider.ts";
import { workoutRecommendationRequest, RECOMMENDATION_PROMPT_VERSION } from "./recommendation.prompt.ts";
import { validateRecommendationSemantics, RECOMMENDATION_POLICY_VERSION } from "./recommendation.semantic.ts";
import type { AIConsentSnapshot } from "./consent.service.ts";
import type { PreparedAIWorkout } from "./safety.service.ts";

// Internal recommendation-only boundary. The orchestrator will choose the
// bounded token budget and acquire the checked context. No caller-provided
// prompt/schema/context and no raw provider prose or output escapes this path.
export async function generateValidatedWorkoutRecommendation(
    owner: string, consent: AIConsentSnapshot, prepared: PreparedAIWorkout, maxCompletionTokens: number,
) {
    const result = await generateConsentedStructured(owner, consent, prepared, workoutRecommendationRequest(maxCompletionTokens));
    return {
        provider: result.provider, model: result.model, usage: result.usage, latencyMs: result.latencyMs,
        promptVersion: RECOMMENDATION_PROMPT_VERSION, policyVersion: RECOMMENDATION_POLICY_VERSION,
        recommendation: validateRecommendationSemantics(result.output, prepared),
    };
}
