import { randomUUID } from "node:crypto";
import mongoose, { Types } from "mongoose";
import AIRecommendationHistory, { AI_HISTORY_LIMITS, type AIRecommendationHistory as History, type GenerationAttempt, type RecommendationRevision } from "../../models/aiRecommendation.model.ts";
import { RecommendationHistoryError, type HistoryHead, type occurrence } from "./recommendationHistory.policy.ts";

type Occurrence = ReturnType<typeof occurrence>;
// Mongoose exposes an untyped collection wrapper; this aggregate exclusively
// uses native atomic operators with the explicit stored document shape.
const collection = () => AIRecommendationHistory.collection as unknown as mongoose.mongo.Collection<History>;
const durableWrite = { writeConcern: { w: "majority" as const } };
export type Claim = { id: string; attemptNumber: number; currentVersion: number; historyId: Types.ObjectId };

function newAttempt(now: Date): GenerationAttempt {
    return { id: randomUUID(), state: "running", startedAt: now,
        expiresAt: new Date(now.getTime() + AI_HISTORY_LIMITS.claimLeaseMs) };
}
function storageError(): never { throw new RecommendationHistoryError("HISTORY_UNAVAILABLE"); }
function duplicate(error: unknown) {
    return !!error && typeof error === "object" && "code" in error && error.code === 11000;
}

// All queries are scoped to the authenticated occurrence. Read only the
// latest successful revision, not the entire potentially multi-MiB history.
export async function readHead(key: Occurrence): Promise<HistoryHead | null> {
    return collection().findOne(key, {
        projection: { _id: 1, currentVersion: 1, attemptNumber: 1, attempt: 1, revisions: { $slice: -1 } },
        readPreference: "primary",
    }).then(row => row as HistoryHead | null).catch(storageError);
}

// A unique compound index is created during server startup. Concurrent first
// writes race on that index; exactly one can insert the occurrence/claim.
export async function insertClaim(key: Occurrence, now: Date): Promise<Claim | null> {
    const attempt = newAttempt(now);
    const historyId = new Types.ObjectId();
    try {
        await collection().insertOne({
            _id: historyId, ...key, currentVersion: 0, attemptNumber: 1,
            attempt, revisions: [], createdAt: now, updatedAt: now,
        }, durableWrite);
        return { id: attempt.id, attemptNumber: 1, currentVersion: 0, historyId };
    } catch (error) {
        if (duplicate(error)) return null;
        storageError();
    }
}

export async function replaceClaim(key: Occurrence, head: HistoryHead, now: Date): Promise<Claim | null> {
    const attempt = newAttempt(now);
    // CAS includes all changing head fields, and independently checks the lease
    // in the database write filter. An old attempt cannot acquire a new claim.
    const changed = await collection().updateOne({
        ...key, _id: head._id, currentVersion: head.currentVersion, attemptNumber: head.attemptNumber,
        "attempt.id": head.attempt.id, "attempt.state": head.attempt.state,
        $or: [{ "attempt.state": { $in: ["failed", "succeeded"] } },
            { "attempt.state": "running", "attempt.expiresAt": { $lte: now } }],
    }, {
        $set: { attempt, updatedAt: now }, $inc: { attemptNumber: 1 },
    }, durableWrite).catch(storageError);
    return changed.modifiedCount === 1 ?
        { id: attempt.id, attemptNumber: head.attemptNumber + 1, currentVersion: head.currentVersion, historyId: head._id } : null;
}

function claimed(key: Occurrence, claim: Claim) {
    return { ...key, _id: claim.historyId, attemptNumber: claim.attemptNumber,
        currentVersion: claim.currentVersion, "attempt.id": claim.id, "attempt.state": "running" as const };
}

// Append the immutable payload and advance the single current pointer in the
// SAME atomic update. No upsert, so an account deletion cannot resurrect history.
export async function publishRevision(key: Occurrence, claim: Claim, revision: RecommendationRevision, now: Date) {
    if (revision.version !== claim.currentVersion + 1 || revision.attemptNumber !== claim.attemptNumber ||
        revision.version > AI_HISTORY_LIMITS.revisionsPerOccurrence)
        throw new RecommendationHistoryError("HISTORY_UNAVAILABLE");
    const result = await collection().updateOne({
        ...claimed(key, claim), "attempt.expiresAt": { $gt: now },
    }, {
        $push: { revisions: revision },
        $set: { currentVersion: revision.version, "attempt.state": "succeeded", updatedAt: now },
    }, durableWrite).catch(storageError);
    if (result.modifiedCount !== 1) throw new RecommendationHistoryError("STALE_GENERATION");
}

export async function failClaim(key: Occurrence, claim: Claim, now: Date) {
    // Failure never changes the prior result and cannot release someone else's
    // claim. Leave a terminal marker: a later retry must be explicitly approved.
    await collection().updateOne(claimed(key, claim), {
        $set: { "attempt.state": "failed", updatedAt: now },
    }, durableWrite).catch(storageError);
}

// A first claim insert racing account deletion may be discovered after the
// deletion sweep. Remove only this new empty record on account-unavailable;
// never erase a prior successful version or another attempt.
export async function removeEmptyClaim(key: Occurrence, claim: Claim) {
    if (claim.currentVersion !== 0) return;
    await collection().deleteOne({
        ...key, _id: claim.historyId, currentVersion: 0, attemptNumber: claim.attemptNumber, "attempt.id": claim.id,
    }, durableWrite).catch(storageError);
}
