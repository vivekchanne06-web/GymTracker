import mongoose, { Types } from "mongoose";
import Model, { type AIRecommendationHistory } from "../../models/aiRecommendation.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { WorkoutStartMode, WorkoutStatus, type IWorkoutSession, type IWorkoutSet } from "../../types/workoutSession.types.ts";
import type { WorkoutRecommendationLink } from "../../types/aiRecommendation.types.ts";
import { isLocalDate } from "../../utils/workoutDate.ts";
import { working } from "../../utils/analytics.ts";
import { requireAIConsent } from "./consent.service.ts";
import { effectiveDecisions, RecommendationDecisionError } from "./recommendationDecision.policy.ts";

const collection = () => Model.collection as unknown as mongoose.mongo.Collection<AIRecommendationHistory>;
const unavailable = (): never => { throw new RecommendationDecisionError("DECISION_UNAVAILABLE"); };

function occurrenceFilter(owner: string, details: Partial<IWorkoutSession>) {
    if (!/^[a-f0-9]{24}$/.test(owner) || details.startMode !== WorkoutStartMode.SCHEDULED ||
        !details.workoutPlanId || !details.workoutDayId || !isLocalDate(details.scheduledDate) ||
        !Number.isSafeInteger(details.planVersion)) return null;
    return { userId: new Types.ObjectId(owner), programId: details.workoutPlanId, dayId: details.workoutDayId,
        scheduledDate: details.scheduledDate! };
}

// Capture the exact observed version and decision prefix once at scheduled
// start. This is a best-effort LOCAL historical association, not applying
// targets or declaring current exercise readiness. No failure blocks logging.
export async function captureRecommendationLink(owner: string, details: Partial<IWorkoutSession>, startedAt: Date): Promise<WorkoutRecommendationLink | undefined> {
    const key = occurrenceFilter(owner, details);
    if (!key) return undefined;
    try {
        const head = await collection().findOne(key, { readPreference: "primary", maxTimeMS: 1000, projection: {
            _id: 1, currentVersion: 1, revisions: { $slice: -1 }, decisions: 1, decisionSequence: 1,
        } });
        const revision = head?.revisions?.[0];
        if (!head || !revision || revision.version !== head.currentVersion || revision.planVersion !== details.planVersion ||
            !(revision.generatedAt instanceof Date) || revision.generatedAt > startedAt) return undefined;
        const consent = await requireAIConsent(owner);
        if (revision.consent.revision !== consent.revision || revision.consent.disclosureVersion !== consent.disclosureVersion) return undefined;
        const decisions = head.decisions ?? [];
        if (!Array.isArray(decisions) || (head.decisionSequence ?? 0) !== decisions.length) return undefined;
        // A concurrently appended decision after the start timestamp is not part
        // of the snapshot. Keep the last complete prefix observed before start.
        let decisionSequence = 0;
        for (const event of decisions) {
            if (!(event.recordedAt instanceof Date) || event.recordedAt > startedAt || event.sequence !== decisionSequence + 1) break;
            decisionSequence = event.sequence;
        }
        return { historyId: head._id, version: revision.version, decisionSequence };
    } catch { return undefined; }
}

// Allowlist actual metrics; no notes or arbitrary text from workout history.
// Record IDs and raw device identifiers stay owner-private, never vendor input.
function actualSet(s: IWorkoutSet) {
    const side = (v: IWorkoutSet["left"]) => v ? { weight: v.weight ?? null, reps: v.reps ?? null, durationSeconds: v.durationSeconds ?? null } : null;
    return { setId: s.setId ? String(s.setId) : null, setNumber: s.setNumber, weight: s.weight ?? null,
        loadUnit: s.loadUnit ?? null, loadBasis: s.loadBasis ?? null, implementCount: s.implementCount ?? null,
        equipmentWeight: s.equipmentWeight ?? null, reps: s.reps ?? null, durationSeconds: s.durationSeconds ?? null,
        left: side(s.left), right: side(s.right), additionalWeight: s.additionalWeight ?? null,
        assistanceWeight: s.assistanceWeight ?? null, assistanceLevel: s.assistanceLevel ?? null, band: s.band ?? null,
        distanceKm: s.distance ?? null, speedKmh: s.speed ?? null, inclinePercent: s.incline ?? null,
        resistance: s.resistance ?? null, rpe: s.rpe ?? null, rir: s.rir ?? null, restSeconds: s.actualRestSeconds ?? null };
}

// Resolve current actual outcomes from the already recorded workout. No
// outcome copy on finish, no second write, no inferred link for old sessions.
// Completed/partial only; corrections update __v and are reflected on reads.
export async function getLinkedRecommendationOutcome(owner: string, sessionId: string) {
    if (![owner, sessionId].every(id => typeof id === "string" && /^[a-f0-9]{24}$/.test(id)))
        throw new RecommendationDecisionError("DECISION_NOT_FOUND");
    const session = await WorkoutSession.findOne({ _id: sessionId, userId: owner })
        .select("userId startMode scheduledDate workoutPlanId workoutDayId planVersion aiRecommendationLink status exercises cardio __v")
        .lean().catch(unavailable);
    if (!session) throw new RecommendationDecisionError("DECISION_NOT_FOUND");
    const link = session.aiRecommendationLink, key = occurrenceFilter(owner, session);
    if (!link || !key) return null;
    const history = await collection().findOne({ ...key, _id: link.historyId, "revisions.version": link.version }, {
        readPreference: "primary", projection: { _id: 1, revisions: { $elemMatch: { version: link.version } },
            decisionSequence: 1, decisions: 1 },
    }).catch(unavailable);
    const revision = history?.revisions?.[0];
    const events = history?.decisions ?? [];
    if (!revision || revision.planVersion !== session.planVersion || link.decisionSequence > (history?.decisionSequence ?? 0) ||
        !Array.isArray(events) || events.length !== (history?.decisionSequence ?? 0))
        throw new RecommendationDecisionError("DECISION_NOT_FOUND");
    const decisions = effectiveDecisions(events, link.version, link.decisionSequence);
    const performed = session.status === WorkoutStatus.COMPLETED || session.status === WorkoutStatus.PARTIAL;
    return {
        historyId: String(link.historyId), version: link.version, decisionSequence: link.decisionSequence,
        sessionId: String(session._id), sessionRevision: Number.isSafeInteger(session.__v) ? session.__v : null,
        status: session.status, decisions,
        // Historical suggestions are not actuals or clearance. Keep their
        // identity and structured targets available for the owner's feedback.
        recommendedExercises: revision.recommendation.exercises.map(r => ({
            slotIndex: r.slotIndex, optionIndex: r.optionIndex, exerciseSlug: revision.bindings.exercises[r.exerciseRef],
            trackingType: r.trackingType, perSide: r.perSide, action: r.action, targets: r.targets,
        })),
        recommendedCardio: revision.recommendation.cardio.map(r => ({ cardioIndex: r.cardioIndex, type: r.type,
            action: r.action, targets: r.targets })),
        exercises: performed ? session.exercises.filter(e => e.plannedSlotIndex !== undefined).map(e => ({
            exerciseId: e.exerciseId ? String(e.exerciseId) : null, slotIndex: e.plannedSlotIndex!,
            exerciseSlug: e.exerciseSlug, trackingType: e.trackingType, perSide: e.perSide,
            equipment: e.equipment ?? null, equipmentContextId: e.equipmentContextId ?? null, skipped: e.skipped,
            matchedOptionIndexes: revision.recommendation.exercises.filter(r =>
                r.slotIndex === e.plannedSlotIndex && revision.bindings.exercises[r.exerciseRef] === e.exerciseSlug &&
                r.trackingType === e.trackingType && r.perSide === e.perSide).map(r => r.optionIndex),
            workingSets: e.sets.filter(working).map(actualSet),
        })) : [],
        cardio: performed ? session.cardio.map((c, index) => ({
            index, type: c.type, intensity: c.intensity, durationSeconds: c.durationMinutes * 60,
            distanceKm: c.distance ?? null, speedKmh: c.speed ?? null, inclinePercent: c.incline ?? null,
            resistance: c.resistance ?? null,
            // Cardio logs have modality but no stable planned-option identity.
            // Do not claim exact option/device attribution for same-type alternatives.
            matchedCardioIndexes: revision.recommendation.cardio.filter(r => r.type === c.type).map(r => r.cardioIndex),
            matchBasis: "modality-only" as const,
        })) : [],
    };
}
