import { AIConsentError } from "./consent.policy.ts";
import { requireAIConsent, type AIConsentSnapshot } from "./consent.service.ts";
import { createGroqProvider } from "./groq.provider.ts";
import type { StructuredAIRequest } from "./provider.ts";
import { checkedContextForInference, consumeCheckedWorkoutContext, revalidateCheckedWorkoutContext, type PreparedAIWorkout } from "./safety.service.ts";

// Internal inference boundary for the future recommendation orchestrator.
// Requires a consumed check-in receipt from prepareCheckedWorkoutContext. This wrapper uses
// the approved Groq provider only, and never returns a result if consent was
// withdrawn, replaced or the account became inactive while it was in flight.
// No auto retry, no persistence; recheck again before any eventual save/apply.
export async function generateConsentedStructured(
    owner: string, snapshot: AIConsentSnapshot, prepared: PreparedAIWorkout, request: Omit<StructuredAIRequest, "context">,
) {
    if (!snapshot || snapshot.owner !== owner) throw new AIConsentError("STATE_CHANGED");
    await consumeCheckedWorkoutContext(owner, snapshot, prepared);
    await requireAIConsent(owner, snapshot);
    const context = checkedContextForInference(owner, snapshot, prepared);
    const result = await createGroqProvider().generateStructured({
        systemPrompt: request.systemPrompt, schemaName: request.schemaName, schema: request.schema,
        maxCompletionTokens: request.maxCompletionTokens, context,
    });
    await revalidateCheckedWorkoutContext(owner, snapshot, prepared);
    await requireAIConsent(owner, snapshot);
    checkedContextForInference(owner, snapshot, prepared);
    return result;
}
