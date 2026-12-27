import mongoose, { Types } from "mongoose";
import Model, { AI_HISTORY_LIMITS, type AIRecommendationHistory, type RecommendationRevision } from "../../models/aiRecommendation.model.ts";
import { occurrence, RecommendationHistoryError } from "./recommendationHistory.policy.ts";
import { effectiveDecisions, RecommendationDecisionError } from "./recommendationDecision.policy.ts";
import { resolveUpcomingAIWorkout } from "./workoutTarget.ts";

const collection = () => Model.collection as unknown as mongoose.mongo.Collection<AIRecommendationHistory>;
const id = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const unavailable = (): never => { throw new RecommendationHistoryError("HISTORY_UNAVAILABLE"); };
const invalid = (): never => { throw new RecommendationHistoryError("INVALID_GENERATION_REQUEST"); };
const missing = (): never => { throw new RecommendationDecisionError("DECISION_NOT_FOUND"); };
function ownerKey(owner: string) {
    if (!id(owner)) return missing();
    return { userId: new Types.ObjectId(owner) };
}
function positive(value: unknown, max: number) {
    if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max)
        return invalid();
    return Number(value);
}

const summaryProjection = { _id: 1, programId: 1, dayId: 1, scheduledDate: 1, currentVersion: 1, attemptNumber: 1,
    "attempt.state": 1, "attempt.expiresAt": 1, updatedAt: 1 };
function summary(row: AIRecommendationHistory) {
    return { historyId: String(row._id), programId: String(row.programId), dayId: String(row.dayId),
        scheduledDate: row.scheduledDate, currentVersion: row.currentVersion, attemptNumber: row.attemptNumber,
        attemptState: row.attempt.state === "running" && row.attempt.expiresAt <= new Date() ? "expired" : row.attempt.state,
        updatedAt: row.updatedAt };
}

// These are local owner-private historical reads, even after consent withdrawal.
// Never treat a returned saved revision as cleared for acceptance or application.
export function publicRevision(revision: RecommendationRevision) {
    const { contextFingerprint: _fingerprint, consent: _consent, ...visible } = revision;
    return visible;
}

function detail(row: AIRecommendationHistory) {
    const sequence = row.decisionSequence ?? 0, events = row.decisions ?? [];
    if (!Array.isArray(events) || sequence !== events.length || !Array.isArray(row.revisions) || row.revisions.length > 1)
        return unavailable();
    const revision = row.revisions[0];
    return { ...summary(row), decisionSequence: sequence,
        revision: revision ? publicRevision(revision) : null,
        decisionEvents: revision ? events.filter(e => e.version === revision.version) : [],
        decisions: revision ? effectiveDecisions(events, revision.version, sequence) : [],
        requiresFreshCheckIn: true };
}

export async function currentRecommendation(owner: string) {
    const { target } = await resolveUpcomingAIWorkout(owner);
    const row = await collection().findOne(occurrence(owner, target), { readPreference: "primary", projection: {
        ...summaryProjection, revisions: { $slice: -1 }, decisionSequence: 1, decisions: 1,
    } }).catch(unavailable);
    return { target, history: row ? detail(row) : null };
}

export async function recommendationHistory(owner: string, query: Record<string, unknown>) {
    if (Object.keys(query).some(k => !["before", "limit"].includes(k))) return invalid();
    const limit = query.limit === undefined ? 20 : positive(query.limit, 30);
    if (query.before !== undefined && !id(query.before)) return invalid();
    const rows = await collection().find({ ...ownerKey(owner),
        ...(query.before ? { _id: { $lt: new Types.ObjectId(query.before as string) } } : {}),
    }, { readPreference: "primary", projection: summaryProjection }).sort({ _id: -1 }).limit(limit + 1).toArray().catch(unavailable);
    return { entries: rows.slice(0, limit).map(summary),
        nextCursor: rows.length > limit ? String(rows[limit - 1]._id) : null };
}

export async function recommendationVersion(owner: string, historyId: string, query: Record<string, unknown>) {
    if (!id(historyId)) return missing();
    if (Object.keys(query).some(k => k !== "version")) return invalid();
    const version = query.version === undefined ? null : positive(query.version, AI_HISTORY_LIMITS.revisionsPerOccurrence);
    const row = await collection().findOne({ ...ownerKey(owner), _id: new Types.ObjectId(historyId),
        ...(version !== null ? { "revisions.version": version } : {}),
    }, { readPreference: "primary", projection: {
        ...summaryProjection, revisions: version === null ? { $slice: -1 } : { $elemMatch: { version } },
        decisionSequence: 1, decisions: 1,
    } }).catch(unavailable);
    if (!row) return missing();
    return detail(row);
}
