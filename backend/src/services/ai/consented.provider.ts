import { AIConsentError } from "./consent.policy.ts";
import { requireAIConsent, type AIConsentSnapshot } from "./consent.service.ts";
import { createGroqProvider } from "./groq.provider.ts";
import type { StructuredAIRequest } from "./provider.ts";

// Internal inference boundary for the future recommendation orchestrator.
// It must acquire the snapshot before context preparation. This wrapper uses
// the approved Groq provider only, and never returns a result if consent was
// withdrawn, replaced or the account became inactive while it was in flight.
// No auto retry, no persistence; recheck again before any eventual save/apply.
export async function generateConsentedStructured(
    owner: string, snapshot: AIConsentSnapshot, request: StructuredAIRequest,
) {
    if (!snapshot || snapshot.owner !== owner) throw new AIConsentError("STATE_CHANGED");
    await requireAIConsent(owner, snapshot);
    const result = await createGroqProvider().generateStructured(request);
    await requireAIConsent(owner, snapshot);
    return result;
}
