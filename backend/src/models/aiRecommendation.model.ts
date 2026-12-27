import mongoose, { Schema, type Types } from "mongoose";
import type { AIConsentSnapshot } from "../services/ai/consent.service.ts";
import type { EvidenceSource } from "../services/ai/context.builder.ts";
import type { StructuredAIResult } from "../services/ai/provider.ts";
import type { WorkoutRecommendationOutput } from "../services/ai/recommendation.schema.ts";
import type { RecommendationDecisionEvent } from "../types/aiRecommendation.types.ts";

// A deliberately bounded aggregate. No eviction/overwrite of successful versions.
// 24 * 128 KiB BSON leaves ample room below MongoDB's 16 MiB document limit,
// and below the existing private export page budget.
export const AI_HISTORY_LIMITS = Object.freeze({
    revisionsPerOccurrence: 24,
    bytesPerRevision: 128 * 1024,
    claimLeaseMs: 10 * 60 * 1000,
    decisionEventsPerOccurrence: 1024,
    bytesPerDecision: 1024,
});

type Result = Omit<StructuredAIResult, "output"> & {
    recommendation: WorkoutRecommendationOutput;
    promptVersion: string;
    policyVersion: string;
};
export type RecommendationRevision = Result & {
    version: number;
    attemptNumber: number;
    generatedAt: Date;
    planVersion: number;
    contextVersion: string;
    contextFingerprint: string;
    consent: Pick<AIConsentSnapshot, "revision" | "disclosureVersion">;
    bindings: {
        exercises: Record<string, string>;
        evidence: Record<string, EvidenceSource>;
        equipment: Record<string, string>;
        bands: Record<string, string>;
    };
};

export type GenerationAttempt = {
    id: string;
    state: "running" | "failed" | "succeeded";
    startedAt: Date;
    expiresAt: Date;
};

export interface AIRecommendationHistory {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    programId: Types.ObjectId;
    dayId: Types.ObjectId;
    scheduledDate: string;
    currentVersion: number;
    attemptNumber: number;
    attempt: GenerationAttempt;
    revisions: RecommendationRevision[];
    decisionSequence?: number; // absent on earlier records == 0
    decisions?: RecommendationDecisionEvent[];
    createdAt: Date;
    updatedAt: Date;
}

const attemptSchema = new Schema<GenerationAttempt>({
    id: { type: String, required: true, match: /^[a-f0-9-]{36}$/ },
    state: { type: String, required: true, enum: ["running", "failed", "succeeded"] },
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
}, { _id: false });

const nonnegativeInteger = { type: Number, required: true, min: 0, validate: Number.isSafeInteger } as const;
const schema = new Schema<AIRecommendationHistory>({
    userId: { type: Schema.Types.ObjectId, required: true, immutable: true, ref: "User" },
    programId: { type: Schema.Types.ObjectId, required: true, immutable: true, ref: "WorkoutProgram" },
    dayId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    scheduledDate: { type: String, required: true, immutable: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    currentVersion: { ...nonnegativeInteger, max: AI_HISTORY_LIMITS.revisionsPerOccurrence },
    attemptNumber: { ...nonnegativeInteger, min: 1 },
    attempt: { type: attemptSchema, required: true, select: false },
    // Only the internal, validated generation orchestrator appends these
    // versioned heterogeneous schema payloads. It checks concrete BSON size,
    // verifies all bindings and never accepts an arbitrary client write.
    revisions: { type: Schema.Types.Mixed, required: true, default: () => [], select: false,
        validate: (rows: RecommendationRevision[]) => Array.isArray(rows) && rows.length <= AI_HISTORY_LIMITS.revisionsPerOccurrence },
    decisionSequence: { type: Number, min: 0, max: AI_HISTORY_LIMITS.decisionEventsPerOccurrence, validate: Number.isSafeInteger, default: undefined },
    decisions: { type: Schema.Types.Mixed, default: undefined, select: false, validate: (rows: RecommendationDecisionEvent[]) =>
        Array.isArray(rows) && rows.length <= AI_HISTORY_LIMITS.decisionEventsPerOccurrence },
}, { timestamps: true, versionKey: false });

// Exclude planVersion: editing the same scheduled occurrence supersedes the
// current recommendation, rather than creating a second current history.
schema.index({ userId: 1, programId: 1, dayId: 1, scheduledDate: 1 }, {
    unique: true, name: "unique_ai_workout_occurrence",
});
schema.index({ userId: 1, _id: 1 }, { name: "owner_ai_history_export" });

export default mongoose.model<AIRecommendationHistory>("AIRecommendationHistory", schema);
