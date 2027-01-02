import mongoose, { Types } from "mongoose";
import Model, { AI_HISTORY_LIMITS, type AIRecommendationHistory } from "../../models/aiRecommendation.model.ts";
import User from "../../models/user.model.ts";
import { UserStatus } from "../../types/user.types.ts";
import type { RecommendationDecisionEvent } from "../../types/aiRecommendation.types.ts";
import { requireAIConsent } from "./consent.service.ts";
import { prepareCheckedWorkoutContext, consumeCheckedWorkoutContext, revalidateCheckedWorkoutContext, checkedContextForInference } from "./safety.service.ts";
import { resolveUpcomingAIWorkout, sameAIWorkoutTarget } from "./workoutTarget.ts";
import { contextFingerprint } from "./recommendationHistory.policy.ts";
import { validateRecommendationSemantics } from "./recommendation.semantic.ts";
import { effectiveDecisions, parseDecision, parseManualTargets, recommendationRow, RecommendationDecisionError } from "./recommendationDecision.policy.ts";

const collection = () => Model.collection as unknown as mongoose.mongo.Collection<AIRecommendationHistory>;
const objectId = (id: string) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
const unavailable = (): never => { throw new RecommendationDecisionError("DECISION_UNAVAILABLE"); };
async function active(owner: string) {
    if (!await User.exists({ _id: owner, status: UserStatus.ACTIVE }).catch(unavailable))
        throw new RecommendationDecisionError("DECISION_NOT_FOUND");
}

// Pre-workout decisions on the current version only. A subsequent version
// does not inherit the user's choices; manual logging is always independent.
export async function recordRecommendationDecision(owner: string, historyId: string, input: unknown, checkIn?: unknown) {
    const choice = parseDecision(input);
    if (!objectId(owner) || !objectId(historyId)) throw new RecommendationDecisionError("DECISION_NOT_FOUND");
    await active(owner);
    const key = { _id: new Types.ObjectId(historyId), userId: new Types.ObjectId(owner) };
    const head = await collection().findOne(key, { readPreference: "primary", projection: {
        _id: 1, programId: 1, dayId: 1, scheduledDate: 1, currentVersion: 1,
        revisions: { $slice: -1 }, decisionSequence: 1, decisions: 1,
    } }).catch(unavailable);
    if (!head || !head.revisions?.length) throw new RecommendationDecisionError("DECISION_NOT_FOUND");
    const saved = head.revisions[0], sequence = head.decisionSequence ?? 0, events = head.decisions ?? [];
    if (!Array.isArray(events) || !Number.isSafeInteger(sequence) || sequence !== events.length)
        throw new RecommendationDecisionError("DECISION_UNAVAILABLE");
    if (head.currentVersion !== choice.version || saved.version !== choice.version || sequence !== choice.expectedSequence)
        throw new RecommendationDecisionError("DECISION_CONFLICT");
    if (sequence >= AI_HISTORY_LIMITS.decisionEventsPerOccurrence) throw new RecommendationDecisionError("DECISION_LIMIT");
    const target = { programId: String(head.programId), dayId: String(head.dayId), planVersion: saved.planVersion,
        scheduledDate: head.scheduledDate };
    recommendationRow(saved.recommendation, choice.target);
    const event: RecommendationDecisionEvent = { sequence: sequence + 1, version: saved.version, target: choice.target,
        action: choice.action, recordedAt: new Date() };
    let recheck: () => Promise<unknown> = () => active(owner);
    if (choice.action === "reject") {
        // A refusal must not require passing a safety check or opting back in.
        // Still prevent retrospective writes to a started/changed occurrence.
        const upcoming = await resolveUpcomingAIWorkout(owner);
        if (!sameAIWorkoutTarget(target, upcoming.target)) throw new RecommendationDecisionError("DECISION_CONTEXT_CHANGED");
    } else {
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, checkIn);
        if (!sameAIWorkoutTarget(target, prepared.localOnly.target) ||
            saved.consent.revision !== consent.revision || saved.consent.disclosureVersion !== consent.disclosureVersion ||
            saved.contextFingerprint !== contextFingerprint(prepared, consent))
            throw new RecommendationDecisionError("DECISION_CONTEXT_CHANGED");
        const validated = validateRecommendationSemantics(saved.recommendation, prepared);
        const current = recommendationRow(validated, choice.target);
        if (choice.action === "accept") {
            // Numerical equipment-dependent AI targets require affirmative
            // user confirmation; this is not verification of actual availability.
            const required = !!(current.targets.resistance ||
                ("load" in current.targets && (current.targets.load || current.targets.assistanceLevel)));
            if (required && !choice.confirmEquipment) throw new RecommendationDecisionError("EQUIPMENT_CONFIRMATION_REQUIRED");
            if (required) event.equipmentConfirmed = true;
        } else {
            const movement = "exerciseRef" in current ?
                prepared.providerContext.exercises.find(e => e.ref === current.exerciseRef) : undefined;
            if ("exerciseRef" in current && !movement) return unavailable();
            event.manualTargets = parseManualTargets(choice.manualTargets, movement && "perSide" in current ? {
                trackingType: movement.trackingType, exerciseType: movement.exerciseType,
                equipment: movement.equipment, perSide: current.perSide,
            } : null);
        }
        await consumeCheckedWorkoutContext(owner, consent, prepared);
        recheck = async () => {
            await requireAIConsent(owner, consent);
            await revalidateCheckedWorkoutContext(owner, consent, prepared);
            await requireAIConsent(owner, consent);
            checkedContextForInference(owner, consent, prepared);
        };
    }
    await recheck();
    event.recordedAt = new Date();
    if (mongoose.mongo.BSON.calculateObjectSize(event) > AI_HISTORY_LIMITS.bytesPerDecision)
        throw new RecommendationDecisionError("DECISION_LIMIT");
    const changed = await collection().updateOne({
        ...key, currentVersion: saved.version,
        ...(sequence === 0 ? { $or: [{ decisionSequence: 0 }, { decisionSequence: { $exists: false } }] } :
            { decisionSequence: sequence }),
    }, { $inc: { decisionSequence: 1 }, $push: { decisions: event }, $set: { updatedAt: event.recordedAt } },
    { writeConcern: { w: "majority" } }).catch(unavailable);
    if (changed.modifiedCount !== 1) throw new RecommendationDecisionError("DECISION_CONFLICT");
    // Never return a success after observing consent/account loss. A
    // cross-document withdrawal can race the event append; it cannot apply AI
    // targets or alter actual sets, and the event remains version-bound.
    await recheck();
    return { decisionSequence: event.sequence, version: saved.version, decision: event,
        decisions: effectiveDecisions([...events, event], saved.version, event.sequence) };
}
