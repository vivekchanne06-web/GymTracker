import { AI_CONTEXT_VERSION } from "../../services/ai/context.builder.ts";
import { Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis, WorkoutStatus } from "../../types/workoutSession.types.ts";
import type { PreparedAIWorkout } from "../../services/ai/safety.service.ts";

export function syntheticScenario(recorded: boolean): PreparedAIWorkout {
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
