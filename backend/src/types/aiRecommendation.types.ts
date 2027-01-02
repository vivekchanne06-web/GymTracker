import type { Types } from "mongoose";
import type { WorkoutLoadBasis } from "./workoutSession.types.ts";

export type RecommendationDecisionTarget =
    { kind: "exercise"; slotIndex: number; optionIndex: number } |
    { kind: "cardio"; cardioIndex: number };

// An independent user-entered intention, never a model-produced target,
// automatic modification, or completed set. Omitted fields stay unspecified.
export type ManualRecommendationTargets = {
    load?: { value: number; unit: "kg" | "lb"; basis: WorkoutLoadBasis; implementCount: 1 | 2 | null };
    reps?: number;
    sets?: number;
    restSeconds?: number;
    durationSeconds?: number;
    distanceKm?: number;
    speedKmh?: number;
    inclinePercent?: number;
    resistance?: number;
    assistanceLevel?: number;
};

export type RecommendationDecisionEvent = {
    sequence: number;
    version: number;
    target: RecommendationDecisionTarget;
    action: "accept" | "reject" | "override";
    manualTargets?: ManualRecommendationTargets;
    equipmentConfirmed?: true;
    recordedAt: Date;
};

// Snapshot only the observed immutable recommendation and event prefix at
// scheduled start. Actual sets/cardio remain exclusively in the workout.
export type WorkoutRecommendationLink = {
    historyId: Types.ObjectId;
    version: number;
    decisionSequence: number;
};
