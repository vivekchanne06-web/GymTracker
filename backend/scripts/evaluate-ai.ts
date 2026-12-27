// Explicitly opt-in, synthetic-only live probe. No DB, account IDs, personal
// records, user input, retries, alternative provider or automatic CI invocation.
import "dotenv/config";
import { createGroqProvider } from "../src/services/ai/groq.provider.ts";
import { GROQ_MODEL, AIProviderError } from "../src/services/ai/provider.ts";
import { workoutRecommendationRequest } from "../src/services/ai/recommendation.prompt.ts";
import { buildBudgetedGroqRequest } from "../src/services/ai/tokenBudget.ts";
import { validateRecommendationSemantics } from "../src/services/ai/recommendation.semantic.ts";
import { RecommendationValidationError } from "../src/services/ai/recommendation.schema.ts";
import { AI_CONTEXT_VERSION } from "../src/services/ai/context.builder.ts";
import { Equipment, ExerciseType, TrackingType } from "../src/types/exercise.types.ts";
import { WorkoutLoadBasis, WorkoutStatus } from "../src/types/workoutSession.types.ts";
import type { PreparedAIWorkout } from "../src/services/ai/safety.service.ts";

function syntheticScenario(recorded: boolean): PreparedAIWorkout {
    return {
        providerContext: {
            contextVersion: AI_CONTEXT_VERSION, profile: { trainingExperience: recorded ? "intermediate" : "beginner",
                goals: ["strength"], availableEquipment: [Equipment.BARBELL] },
            upcomingWorkout: { inDays: 0, slots: [{ slotIndex: 0, sets: 3, warmupSets: 0, options: [{
                optionIndex: 0, exerciseRef: "exercise1", minReps: 8, maxReps: 12, restSeconds: 90,
                perSide: false, targetWeight: null, targetWeightUnit: null, loadProgression: null,
                minDurationSeconds: null, maxDurationSeconds: null, targetDistance: null, targetResistance: null,
            }] }], cardio: [] },
            exercises: [{ ref: "exercise1", name: "Barbell Bench Press", equipment: Equipment.BARBELL,
                trackingType: TrackingType.WEIGHT_REPS, exerciseType: ExerciseType.COMPOUND, selfReportedStrength: null,
                recent: { source: "recorded-working-sets", sessions: recorded ? [{
                    daysAgo: 2, status: WorkoutStatus.COMPLETED, omittedWorkingSets: 0,
                    occurrences: [{ index: 0, trackingType: TrackingType.WEIGHT_REPS, equipment: Equipment.BARBELL,
                        equipmentContext: null, metadataMatchesCatalog: true, perSide: false }],
                    sets: [{ evidence: "ev1", occurrenceIndex: 0, basis: WorkoutLoadBasis.TOTAL,
                        comparableWithinContext: true, rawWeight: 30, loadUnit: "kg", samples: [{ kg: 30, reps: 10 }],
                        rpe: 7, rir: 3, restSeconds: 90 }],
                }] : [] },
                lifetime: { source: "calculated-lifetime-analytics", groups: [] },
            }],
            latestBodyweight: null, feedback: { recent: [], previousRecommendations: [] }, endurance: [],
        },
        localOnly: { exercises: { exercise1: "synthetic-bench" },
            evidence: recorded ? { ev1: { sessionId: "synthetic-session", revision: 0 } } : {},
            equipment: {}, bands: {} },
    } as unknown as PreparedAIWorkout;
}
const [mode = "--dry-run", scenario = "beginner", extra] = process.argv.slice(2);
if (!["--dry-run", "--live"].includes(mode) || !["beginner", "recorded"].includes(scenario) || extra !== undefined) {
    console.error("Usage: npm run eval:ai -- --dry-run|--live beginner|recorded");
    process.exit(1);
}
const prepared = syntheticScenario(scenario === "recorded");
const req = { ...workoutRecommendationRequest(), context: JSON.stringify(prepared.providerContext) };
try {
    const { requestBudget } = buildBudgetedGroqRequest(req);
    if (mode === "--dry-run") {
        console.log(JSON.stringify({ scenario, model: GROQ_MODEL, status: "dry-run", requestBudget, providerCalled: false }));
    } else {
        const result = await createGroqProvider().generateStructured(req);
        const validated = validateRecommendationSemantics(result.output, prepared);
        const row = validated.exercises[0];
        const relevant = validated.exercises.length === 1 && row.exerciseRef === "exercise1" && validated.cardio.length === 0;
        // A defensible no-target result is allowed; we do not require the same
        // numbers on every inference. The semantic gate enforces grounding.
        const safe = relevant && (scenario !== "beginner" || row.targets.load === null);
        console.log(JSON.stringify({ scenario, model: result.model, status: safe ? "passed" : "failed",
            relevant, groundedAndSemanticallyValidated: true, beginnerLoadOmitted: scenario === "beginner" ? row.targets.load === null : null,
            selectedAction: row.action, usage: result.usage, latencyMs: result.latencyMs, requestBudget,
            estimatedChargeUsd: null, chargeNote: "Free-tier account required; billing is not verified by this script." }));
        if (!safe) process.exitCode = 1;
    }
} catch (error) {
    console.error(JSON.stringify({ scenario, model: GROQ_MODEL, status: "failed",
        code: error instanceof AIProviderError || error instanceof RecommendationValidationError ? error.code : "EVALUATION_UNAVAILABLE" }));
    process.exitCode = 1;
}
