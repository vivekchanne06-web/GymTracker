import { reserve } from "../coach/storage.ts";
import { AIConsentError } from "./consent.policy.ts";
import { requireAIConsent, type AIConsentSnapshot } from "./consent.service.ts";
import { createGroqProvider } from "./groq.provider.ts";
import { withKnowledge, workoutRecommendationRequest } from "./recommendation.prompt.ts";
import { buildBudgetedGroqRequest } from "./tokenBudget.ts";
import { checkedContextForInference, consumeCheckedWorkoutContext, revalidateCheckedWorkoutContext, type PreparedAIWorkout } from "./safety.service.ts";

// Internal inference boundary for the future recommendation orchestrator.
// Requires a consumed check-in receipt from prepareCheckedWorkoutContext. This wrapper uses
// the approved Groq provider only, and never returns a result if consent was
// withdrawn, replaced or the account became inactive while it was in flight.
// No auto retry, no persistence; recheck again before any eventual save/apply.
export async function generateConsentedStructured(
    owner: string, snapshot: AIConsentSnapshot, prepared: PreparedAIWorkout,
) {
    if (!snapshot || snapshot.owner !== owner) throw new AIConsentError("STATE_CHANGED");
    await consumeCheckedWorkoutContext(owner, snapshot, prepared);
    await requireAIConsent(owner, snapshot);
    const context = checkedContextForInference(owner, snapshot, prepared);
    // Budget the complete authorized projection before even constructing the
    // provider. A failed preflight consumes the single-use receipt; no retry,
    // truncation, alternate prompt/schema or client-selected token cap.
    const request = { ...workoutRecommendationRequest(), context: withKnowledge(context) };
    buildBudgetedGroqRequest(request);
    const provider = createGroqProvider();
    await reserve();
    const result = await provider.generateStructured(request);
    // Account deletion/revocation takes precedence over a missing schedule.
    await requireAIConsent(owner, snapshot);
    await revalidateCheckedWorkoutContext(owner, snapshot, prepared);
    await requireAIConsent(owner, snapshot);
    checkedContextForInference(owner, snapshot, prepared);
    return result;
}
