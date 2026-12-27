import { requireAIConsent } from "./consent.service.ts";
import { AIConsentError } from "./consent.policy.ts";
import { buildUpcomingWorkoutContext } from "./context.builder.ts";
import { prepareCheckedWorkoutContext, consumeCheckedWorkoutContext, checkedContextForInference,
    revalidateCheckedWorkoutContext } from "./safety.service.ts";
import { generateValidatedWorkoutRecommendation } from "./recommendation.service.ts";
import { validateRecommendationSemantics } from "./recommendation.semantic.ts";
import { chooseGeneration, contextFingerprint, makeRevision, occurrence, regenerationAttempt,
    RecommendationHistoryError } from "./recommendationHistory.policy.ts";
import { readHead, insertClaim, replaceClaim, publishRevision, failClaim, removeEmptyClaim, type Claim } from "./recommendationHistory.repository.ts";

// Future route boundary. It accepts only the current check-in plus an optional
// explicit retry/regeneration CAS. No caller-chosen context, owner override,
// provider options, cached result ID or recommendation payload.
export async function generateDurableWorkoutRecommendation(owner: string, checkIn: unknown, regeneration?: unknown) {
    const expected = regenerationAttempt(regeneration);
    const { prepared, consent } = await prepareCheckedWorkoutContext(owner, checkIn);
    const key = occurrence(owner, prepared.localOnly.target);
    const fingerprint = contextFingerprint(prepared, consent);
    await requireAIConsent(owner, consent);
    let head = await readHead(key);
    let choice = chooseGeneration(head, fingerprint, expected, new Date());

    const verifyContext = async () => {
        await requireAIConsent(owner, consent);
        const fresh = await buildUpcomingWorkoutContext(owner);
        if (contextFingerprint(fresh, consent) !== fingerprint)
            throw new RecommendationHistoryError("CONTEXT_CHANGED");
        await revalidateCheckedWorkoutContext(owner, consent, prepared);
        await requireAIConsent(owner, consent);
        checkedContextForInference(owner, consent, prepared);
    };
    const verifyCurrent = async (version: number) => {
        const latest = await readHead(key);
        if (!latest || latest.currentVersion !== version ||
            latest.revisions[0]?.contextFingerprint !== fingerprint)
            throw new RecommendationHistoryError("STALE_GENERATION", latest ?? undefined);
        await requireAIConsent(owner, consent);
        checkedContextForInference(owner, consent, prepared);
        return latest;
    };
    const reuse = async (revision: NonNullable<typeof head>["revisions"][number]) => {
        // A cache hit still uses the freshly passed local check-in and current
        // consent; the exact prepared context binds the saved result to today's
        // evidence. Revalidate semantics rather than trusting old storage.
        await consumeCheckedWorkoutContext(owner, consent, prepared);
        await requireAIConsent(owner, consent);
        const recommendation = validateRecommendationSemantics(revision.recommendation, prepared);
        await verifyContext();
        // A concurrent explicit regeneration could have superseded the hit
        // while validating it. Do not return a known superseded revision.
        const latest = await verifyCurrent(revision.version);
        return { historyId: String(latest._id), reused: true as const, currentVersion: revision.version, attemptNumber: latest.attemptNumber,
            revision: { ...revision, recommendation } };
    };
    if (choice.kind === "reuse") return reuse(choice.revision);

    const claim: Claim | null = choice.kind === "first" ? await insertClaim(key, new Date()) :
        await replaceClaim(key, head!, new Date());
    if (!claim) {
        // Re-read a racing winner once; never automatically try to acquire a
        // second claim. A completed identical first request can be reused.
        head = await readHead(key);
        choice = chooseGeneration(head, fingerprint, expected, new Date());
        if (choice.kind === "reuse") return reuse(choice.revision);
        throw new RecommendationHistoryError("STALE_GENERATION", head ?? undefined);
    }

    try {
        await requireAIConsent(owner, consent);
        const result = await generateValidatedWorkoutRecommendation(owner, consent, prepared);
        // Rebuild the full bounded context after provider completion. Detect
        // plan, history, profile, measurement, source revision or pseudonym
        // changes visible to the builder. Never replace the authorized context.
        await verifyContext();
        const revision = makeRevision(result, prepared, consent, fingerprint,
            claim.currentVersion + 1, claim.attemptNumber, new Date());
        await publishRevision(key, claim, revision, new Date());
        // A cross-document check cannot be atomic with Mongo publication. A
        // revision is tagged with its exact consent version and never reusable
        // under a withdrawn/regranted snapshot. Do not return known stale data.
        await revalidateCheckedWorkoutContext(owner, consent, prepared);
        await requireAIConsent(owner, consent);
        checkedContextForInference(owner, consent, prepared);
        const latest = await verifyCurrent(revision.version);
        return { historyId: String(latest._id), reused: false as const, currentVersion: revision.version, attemptNumber: latest.attemptNumber, revision };
    } catch (error) {
        // If cleanup fails (process/DB outage), the fenced claim remains until
        // expiry; only an explicit fresh retry may replace an expired claim.
        if (error instanceof AIConsentError && error.code === "ACCOUNT_UNAVAILABLE")
            await removeEmptyClaim(key, claim).catch(() => undefined);
        await failClaim(key, claim, new Date()).catch(() => undefined);
        throw error;
    }
}
