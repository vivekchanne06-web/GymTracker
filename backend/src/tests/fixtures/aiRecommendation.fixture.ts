import type { PreparedAIWorkout } from "../../services/ai/safety.service.ts";
import type { WorkoutRecommendationOutput } from "../../services/ai/recommendation.schema.ts";
import { RECOMMENDATION_SCHEMA_VERSION } from "../../services/ai/recommendation.schema.ts";
import { TrackingType } from "../../types/exercise.types.ts";
import { GROQ_MODEL } from "../../services/ai/provider.ts";
import { RECOMMENDATION_PROMPT_VERSION, workoutRecommendationRequest } from "../../services/ai/recommendation.prompt.ts";
import { RECOMMENDATION_POLICY_VERSION } from "../../services/ai/recommendation.semantic.ts";
import { buildBudgetedGroqRequest } from "../../services/ai/tokenBudget.ts";
import type { AIWorkoutTarget } from "../../services/ai/workoutTarget.ts";

export const syntheticOwner = "100000000000000000000001";
export const syntheticTarget: AIWorkoutTarget = {
    programId: "200000000000000000000001", dayId: "300000000000000000000001",
    scheduledDate: "2027-01-01", planVersion: 0,
};

export function syntheticNoTarget(): WorkoutRecommendationOutput {
    return { schemaVersion: RECOMMENDATION_SCHEMA_VERSION, optionalSuggestions: [], cardio: [],
        exercises: [{ slotIndex: 0, optionIndex: 0, exerciseRef: "exercise1", trackingType: TrackingType.WEIGHT_REPS,
            perSide: false, action: "no-target", reason: "Collect recorded data.", evidenceRefs: [],
            limitations: [], safetyNotes: [], usesSelfReportedStrength: false,
            targets: { load: null, reps: null, sets: null, restSeconds: null, durationSeconds: null, distanceKm: null,
                speedKmh: null, paceSecondsPerKm: null, inclinePercent: null, resistance: null, assistanceLevel: null,
                equipmentContextRef: null, bandRef: null },
        }],
    };
}

export function syntheticPrepared(target = syntheticTarget): PreparedAIWorkout {
    return {
        providerContext: { contextVersion: "fixed-recent-lifetime-v4", synthetic: "input-not-to-be-stored" },
        localOnly: { target: { ...target }, bytes: 10, exercises: { exercise1: "bench" },
            evidence: { ev1: { sessionId: "100000000000000000000003", revision: 1, setNumber: 1 },
                ev2: { sessionId: "100000000000000000000004", revision: 2 } },
            equipment: { equipment1: "rack-1", equipment2: "unused-rack" }, bands: { band1: "synthetic-band" } },
    } as unknown as PreparedAIWorkout;
}

export function syntheticResult(recommendation = syntheticNoTarget()) {
    const requestBudget = buildBudgetedGroqRequest({ ...workoutRecommendationRequest(), context: "{}" }).requestBudget;
    return { provider: "groq", model: GROQ_MODEL, recommendation, latencyMs: 123,
        usage: { inputTokens: 20, outputTokens: 12, totalTokens: 32 }, requestBudget,
        promptVersion: RECOMMENDATION_PROMPT_VERSION, policyVersion: RECOMMENDATION_POLICY_VERSION,
    };
}
