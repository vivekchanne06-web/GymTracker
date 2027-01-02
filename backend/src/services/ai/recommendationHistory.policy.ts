import { createHash } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { AI_HISTORY_LIMITS, type AIRecommendationHistory, type RecommendationRevision } from "../../models/aiRecommendation.model.ts";
import { isLocalDate } from "../../utils/workoutDate.ts";
import type { AIConsentSnapshot } from "./consent.service.ts";
import type { PreparedAIWorkout } from "./safety.service.ts";
import { RECOMMENDATION_PROMPT_VERSION } from "./recommendation.prompt.ts";
import { RECOMMENDATION_POLICY_VERSION } from "./recommendation.semantic.ts";
import { RECOMMENDATION_SCHEMA_VERSION } from "./recommendation.schema.ts";
import { GROQ_MODEL } from "./provider.ts";
import { AI_REQUEST_BUDGET } from "./tokenBudget.ts";
import type { AIWorkoutTarget } from "./workoutTarget.ts";
import type { generateValidatedWorkoutRecommendation } from "./recommendation.service.ts";

export type HistoryHead = Pick<AIRecommendationHistory, "_id" | "currentVersion" | "attemptNumber" | "attempt" | "revisions">;

export type HistoryErrorCode = "INVALID_GENERATION_REQUEST" | "GENERATION_IN_PROGRESS" | "REGENERATION_REQUIRED" |
    "STALE_GENERATION" | "HISTORY_LIMIT" | "HISTORY_UNAVAILABLE" | "CONTEXT_CHANGED";

export class RecommendationHistoryError extends Error {
    readonly progress?: { currentVersion: number; attemptNumber: number };
    constructor(readonly code: HistoryErrorCode, head?: HistoryHead) {
        super("The workout recommendation is unavailable. Continue manually or refresh its status.");
        this.name = "RecommendationHistoryError";
        if (head) this.progress = { currentVersion: head.currentVersion, attemptNumber: head.attemptNumber };
    }
}

// Explicit regenerate/retry requires the last observed attempt number (including
// failed attempts), not just the last successful version. A stale click cannot
// initiate another provider call after a concurrent winner succeeds or fails.
export function regenerationAttempt(input: unknown): number | null {
    if (input === undefined) return null;
    if (!input || typeof input !== "object" || Array.isArray(input) ||
        Object.keys(input).length !== 1 || !Object.hasOwn(input, "expectedAttempt"))
        throw new RecommendationHistoryError("INVALID_GENERATION_REQUEST");
    const attempt = (input as { expectedAttempt: unknown }).expectedAttempt;
    if (typeof attempt !== "number" || !Number.isSafeInteger(attempt) || attempt < 1)
        throw new RecommendationHistoryError("INVALID_GENERATION_REQUEST");
    return attempt;
}

export function occurrence(owner: string, target: AIWorkoutTarget) {
    if (![owner, target.programId, target.dayId].every(id => typeof id === "string" && /^[a-f0-9]{24}$/.test(id)) ||
        !isLocalDate(target.scheduledDate) || !Number.isSafeInteger(target.planVersion) || target.planVersion < 0)
        throw new RecommendationHistoryError("INVALID_GENERATION_REQUEST");
    return {
        userId: new Types.ObjectId(owner), programId: new Types.ObjectId(target.programId),
        dayId: new Types.ObjectId(target.dayId), scheduledDate: target.scheduledDate,
    };
}

// Deliberately exact, not fuzzy or normalized by value. This includes local
// source/revision and pseudonym mappings, not merely the text sent to the LLM.
// Key/order changes may conservatively cause a cache miss. No raw check-in data.
export function contextFingerprint(prepared: PreparedAIWorkout, consent: AIConsentSnapshot) {
    return createHash("sha256").update(JSON.stringify({
        provider: "groq", model: GROQ_MODEL, prompt: RECOMMENDATION_PROMPT_VERSION,
        schema: RECOMMENDATION_SCHEMA_VERSION, policy: RECOMMENDATION_POLICY_VERSION,
        budget: AI_REQUEST_BUDGET.version, consent,
        providerContext: prepared.providerContext, localOnly: prepared.localOnly,
    })).digest("hex");
}

export function chooseGeneration(head: HistoryHead | null, fingerprint: string, expected: number | null, now: Date) {
    if (!head) {
        if (expected !== null) throw new RecommendationHistoryError("STALE_GENERATION");
        return { kind: "first" } as const;
    }
    if (!Array.isArray(head.revisions) || head.revisions.length > 1)
        throw new RecommendationHistoryError("HISTORY_UNAVAILABLE");
    const latest = head.revisions[0];
    if (!Number.isSafeInteger(head.attemptNumber) || head.attemptNumber < 1 ||
        !Number.isSafeInteger(head.currentVersion) || head.currentVersion < 0 ||
        head.currentVersion > AI_HISTORY_LIMITS.revisionsPerOccurrence ||
        (head.currentVersion === 0 ? head.revisions.length !== 0 : latest?.version !== head.currentVersion) ||
        !head.attempt || typeof head.attempt.id !== "string" || !["running", "failed", "succeeded"].includes(head.attempt.state) ||
        !(head.attempt.expiresAt instanceof Date) || !Number.isFinite(head.attempt.expiresAt.getTime()))
        throw new RecommendationHistoryError("HISTORY_UNAVAILABLE");
    if (expected !== null && expected !== head.attemptNumber)
        throw new RecommendationHistoryError("STALE_GENERATION", head);
    if (head.attempt.state === "running" && head.attempt.expiresAt > now)
        throw new RecommendationHistoryError("GENERATION_IN_PROGRESS", head);
    if (expected === null) {
        // A failed regeneration does not erase the last still-exact version.
        if (latest?.contextFingerprint === fingerprint)
            return { kind: "reuse", revision: latest } as const;
        throw new RecommendationHistoryError("REGENERATION_REQUIRED", head);
    }
    if (head.currentVersion >= AI_HISTORY_LIMITS.revisionsPerOccurrence ||
        !Number.isSafeInteger(head.attemptNumber + 1))
        throw new RecommendationHistoryError("HISTORY_LIMIT", head);
    return { kind: "claim" } as const;
}

export function makeRevision(
    result: Awaited<ReturnType<typeof generateValidatedWorkoutRecommendation>>,
    prepared: PreparedAIWorkout, consent: AIConsentSnapshot, fingerprint: string,
    version: number, attemptNumber: number, generatedAt: Date,
): RecommendationRevision {
    // Store only the validated recommendation/metadata and references that it
    // actually cites; do not retain the full external request, raw output or
    // unrelated source evidence. All binding values remain owner-private.
    const local = prepared.localOnly;
    const selected = <T>(map: Record<string, T>, keys: Iterable<string>) => {
        const result: Record<string, T> = {};
        for (const key of new Set(keys)) {
            if (!Object.hasOwn(map, key)) throw new RecommendationHistoryError("HISTORY_UNAVAILABLE");
            result[key] = map[key];
        }
        return result;
    };
    const { recommendation } = result;
    const rows = [...recommendation.exercises, ...recommendation.cardio];
    const revision: RecommendationRevision = {
        // Explicit allowlist; no raw model response even if result grows later.
        provider: result.provider, model: result.model, usage: result.usage, requestBudget: result.requestBudget,
        latencyMs: result.latencyMs, promptVersion: result.promptVersion, policyVersion: result.policyVersion,
        recommendation, version, attemptNumber, generatedAt, planVersion: local.target.planVersion,
        contextVersion: prepared.providerContext.contextVersion, contextFingerprint: fingerprint,
        consent: { revision: consent.revision, disclosureVersion: consent.disclosureVersion },
        bindings: {
            exercises: selected(local.exercises, recommendation.exercises.map(r => r.exerciseRef)),
            evidence: selected(local.evidence, rows.flatMap(r => r.evidenceRefs)),
            equipment: selected(local.equipment, recommendation.exercises.flatMap(r => r.targets.equipmentContextRef ? [r.targets.equipmentContextRef] : [])),
            bands: selected(local.bands, recommendation.exercises.flatMap(r => r.targets.bandRef ? [r.targets.bandRef] : [])),
        },
    };
    // Count BSON, not only JSON, before appending to the bounded aggregate.
    // Reject rather than remove versions or truncate a recommendation.
    let size: number;
    try { size = mongoose.mongo.BSON.calculateObjectSize(revision); }
    catch { throw new RecommendationHistoryError("HISTORY_UNAVAILABLE"); }
    if (size > AI_HISTORY_LIMITS.bytesPerRevision) throw new RecommendationHistoryError("HISTORY_LIMIT");
    return revision;
}
