import { describe, expect, it, vi } from "vitest";
import { Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { CardioType } from "../../types/workoutPlan.types.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import type { buildUpcomingWorkoutContext } from "../../services/ai/context.builder.ts";
import {
    RECOMMENDATION_SCHEMA, RECOMMENDATION_SCHEMA_NAME, RECOMMENDATION_SCHEMA_VERSION,
    parseWorkoutRecommendation, type WorkoutRecommendationOutput, type ExerciseRecommendation, type CardioRecommendation,
} from "../../services/ai/recommendation.schema.ts";
import { validateWorkoutRecommendation } from "../../services/ai/recommendation.validator.ts";
import { createGroqProvider, GROQ_MODEL } from "../../services/ai/groq.provider.ts";
import { workoutRecommendationRequest } from "../../services/ai/recommendation.prompt.ts";
import { AI_REQUEST_BUDGET } from "../../services/ai/tokenBudget.ts";

type Prepared = Awaited<ReturnType<typeof buildUpcomingWorkoutContext>>;

const enduranceTargets = (): CardioRecommendation["targets"] => ({
    durationSeconds: null, distanceKm: null, speedKmh: null, paceSecondsPerKm: null, inclinePercent: null, resistance: null,
});
const targets = (): ExerciseRecommendation["targets"] => ({
    ...enduranceTargets(), load: null, reps: null, sets: null, restSeconds: null, assistanceLevel: null,
    bandRef: null, equipmentContextRef: null,
});
const advice = () => ({
    action: "collect-data" as const, reason: "Synthetic fixture, record more data.",
    evidenceRefs: [] as string[], limitations: ["Not enough comparable observations."], safetyNotes: [] as string[],
});
const benchReading = () => ({ min: 40, max: 45, unit: "kg" as const, basis: WorkoutLoadBasis.TOTAL, implementCount: null });
function bench(slotIndex = 0, optionIndex = 0): ExerciseRecommendation {
    return {
        ...advice(), slotIndex, optionIndex, exerciseRef: "exercise1", trackingType: TrackingType.WEIGHT_REPS,
        perSide: false, usesSelfReportedStrength: false, targets: { ...targets(), load: benchReading(), reps: { min: 8, max: 10 }, sets: 3, restSeconds: 90 },
        action: "maintain", evidenceRefs: ["ev1", "ev2"],
    };
}
function pushup(): ExerciseRecommendation {
    return {
        ...advice(), slotIndex: 0, optionIndex: 1, exerciseRef: "exercise2", trackingType: TrackingType.REPS,
        perSide: false, usesSelfReportedStrength: true, targets: { ...targets(), reps: { min: 5, max: 8 } },
    };
}
function walking(cardioIndex = 0): CardioRecommendation {
    return {
        ...advice(), cardioIndex, type: CardioType.WALKING, evidenceRefs: ["ev3"],
        targets: { ...enduranceTargets(), durationSeconds: { min: 600, max: 900 }, speedKmh: { min: 2, max: 3 } },
    };
}
function response(): WorkoutRecommendationOutput {
    return { schemaVersion: RECOMMENDATION_SCHEMA_VERSION, exercises: [bench(), pushup(), bench(1)], cardio: [walking(), walking(1)], optionalSuggestions: [] };
}
function prepared(): Prepared {
    return {
        providerContext: {
            upcomingWorkout: {
                slots: [
                    { slotIndex: 0, options: [
                        { optionIndex: 0, exerciseRef: "exercise1", perSide: false },
                        { optionIndex: 1, exerciseRef: "exercise2", perSide: false },
                    ] },
                    { slotIndex: 1, options: [{ optionIndex: 0, exerciseRef: "exercise1", perSide: false }] },
                ],
                cardio: [{ cardioIndex: 0, type: CardioType.WALKING }, { cardioIndex: 1, type: CardioType.WALKING }],
            },
            exercises: [
                { ref: "exercise1", trackingType: TrackingType.WEIGHT_REPS, equipment: Equipment.BARBELL, exerciseType: ExerciseType.COMPOUND, selfReportedStrength: null,
                    recent: { sessions: [{ occurrences: [{ equipmentContext: "equipment1" }], sets: [{ evidence: "ev1", band: "band1" }] }] },
                    lifetime: { groups: [{ equipmentContext: "equipment1", band: "band1", first: { evidence: "ev2" }, latest: { evidence: "ev1" }, records: [{ source: { evidence: "ev2" } }] }] },
                },
                { ref: "exercise2", trackingType: TrackingType.REPS, equipment: Equipment.BODYWEIGHT, exerciseType: ExerciseType.CALISTHENICS,
                    selfReportedStrength: { source: "self-reported" }, recent: { sessions: [] }, lifetime: { groups: [] } },
            ],
            endurance: [{ type: CardioType.WALKING, recent: [{ evidence: "ev3" }], records: { longest: { evidence: "ev3" }, fastest: null } }],
            feedback: { recent: [{ evidence: "ev4" }] },
        },
        localOnly: {
            exercises: { exercise1: "bench", exercise2: "push-up" },
            evidence: { ev1: { sessionId: "a" }, ev2: { sessionId: "b" }, ev3: { sessionId: "c" }, ev4: { sessionId: "d" } },
        },
    } as unknown as Prepared;
}
function withExercise(edit: (recommendation: ExerciseRecommendation) => void) {
    const output = response();
    edit(output.exercises[0]);
    return output;
}
function expectInvalid(value: unknown, code: string, ctx = prepared()) {
    expect(() => validateWorkoutRecommendation(value, ctx)).toThrow(expect.objectContaining({ code }));
}

describe("strict workout recommendation schema", () => {
    it("requires every declared object property and forbids additional properties at every level", () => {
        function inspect(schema: any) {
            if (schema.type === "object") {
                expect(schema.additionalProperties).toBe(false);
                expect(schema.required).toEqual(Object.keys(schema.properties));
                Object.values(schema.properties).forEach(inspect);
            } else if (schema.type === "array") inspect(schema.items);
            else if (schema.anyOf) schema.anyOf.forEach(inspect);
        }
        inspect(RECOMMENDATION_SCHEMA);
        expect(parseWorkoutRecommendation(response())).toEqual(response());
    });

    it("passes the actual schema and synthetic complete workout to the real SDK through one mocked request", async () => {
        const fixture = response();
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
            id: "synthetic", object: "chat.completion", created: 1, model: GROQ_MODEL,
            choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(fixture) } }],
        }));
        const provider = createGroqProvider({ GROQ_API_KEY: "synthetic-not-a-real-key" }, { fetch });
        const result = await provider.generateStructured({
            schemaName: RECOMMENDATION_SCHEMA_NAME, schema: RECOMMENDATION_SCHEMA,
            systemPrompt: "Synthetic schema fixture only", context: "Synthetic workout fixture", maxCompletionTokens: 4000,
        });
        expect(fetch).toHaveBeenCalledTimes(1);
        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.response_format.json_schema).toEqual({ name: RECOMMENDATION_SCHEMA_NAME, strict: true, schema: RECOMMENDATION_SCHEMA });
        expect(validateWorkoutRecommendation(result.output, prepared())).toEqual(fixture);
    });

    it.each([
        null, [], {}, "invalid", { ...response(), schemaVersion: "v0" },
        { ...response(), userId: "forbidden" },
        { ...response(), exercises: [{ ...bench(), exerciseRef: undefined }] },
        { ...response(), exercises: [{ ...bench(), targets: { ...targets(), weight: 20 } }] },
        { ...response(), exercises: [{ ...bench(), targets: { ...targets(), reps: { min: 1 } } }] },
        { ...response(), exercises: [{ ...bench(), targets: { ...targets(), load: { ...benchReading(), unit: "stone" } } }] },
        { ...response(), exercises: [{ ...bench(), targets: { ...targets(), load: { ...benchReading(), min: "40" } } }] },
        withExercise(r => { r.targets.reps = { min: 2.2, max: 5 }; }),
        withExercise(r => { r.targets.load!.min = Infinity; }),
        withExercise(r => { r.targets.load!.max = NaN; }),
        withExercise(r => { r.targets.load!.max = Number.MAX_VALUE; }),
        withExercise(r => { r.reason = " "; }),
        withExercise(r => { r.reason = "x".repeat(321); }),
        withExercise(r => { r.reason = "bad\u0000text"; }),
        withExercise(r => { r.evidenceRefs = ["ev1", "ev1"]; }),
        withExercise(r => { r.evidenceRefs = Array.from({length: 7}, (_, i) => "ev" + i); }),
        withExercise(r => { r.limitations = Array(4).fill("test"); }),
        withExercise(r => { r.safetyNotes = Array(4).fill("test"); }),
        { ...response(), exercises: Array.from({length: 41}, () => bench()) },
        { ...response(), exercises: Array.from({length: 49}, () => bench()) },
        { ...response(), exercises: new Array(1) },
        { ...response(), cardio: Array.from({length: 9}, () => walking()) },
        { ...response(), optionalSuggestions: Array(4).fill("test") },
    ].map(value => [value]))("rejects malformed/oversized untrusted JSON (%#)", value => {
        expect(() => parseWorkoutRecommendation(value)).toThrow(expect.objectContaining({ code: "INVALID_STRUCTURE" }));
    });
});

describe("recommendation binding to owner-scoped upcoming options", () => {
    it("accepts repeated exercises and repeated cardio types but returns deterministic plan order", () => {
        const output = response();
        output.exercises.reverse(); output.cardio.reverse();
        expect(validateWorkoutRecommendation(output, prepared())).toEqual(response());
        expect(output.exercises[0].slotIndex).toBe(1);
    });

    it("supports the maximum 40 planned exercise options and eight cardio choices without dropping any", () => {
        const o = response(), c = prepared();
        c.providerContext.upcomingWorkout.slots = Array.from({ length: 20 }, (_, slotIndex) => ({
            slotIndex, options: [{ optionIndex: 0, exerciseRef: "exercise1", perSide: false },
                { optionIndex: 1, exerciseRef: "exercise1", perSide: false }],
        })) as typeof c.providerContext.upcomingWorkout.slots;
        c.providerContext.upcomingWorkout.cardio = Array.from({ length: 8 }, (_, cardioIndex) => ({
            cardioIndex, type: CardioType.WALKING,
        })) as typeof c.providerContext.upcomingWorkout.cardio;
        o.exercises = Array.from({ length: 20 }, (_, i) => [bench(i), bench(i, 1)]).flat();
        o.cardio = Array.from({ length: 8 }, (_, i) => walking(i));
        expect(validateWorkoutRecommendation(o, c)).toEqual(o);
    });

    it("attempts all 48 synthetic alternatives in one bounded request and rejects over-budget usage instead of splitting", async () => {
        const o = response(), c = prepared();
        c.providerContext.upcomingWorkout.slots = Array.from({ length: 20 }, (_, slotIndex) => ({
            slotIndex, options: [{ optionIndex: 0, exerciseRef: "exercise1", perSide: false },
                { optionIndex: 1, exerciseRef: "exercise1", perSide: false }],
        })) as typeof c.providerContext.upcomingWorkout.slots;
        c.providerContext.upcomingWorkout.cardio = Array.from({ length: 8 }, (_, cardioIndex) => ({
            cardioIndex, type: CardioType.WALKING,
        })) as typeof c.providerContext.upcomingWorkout.cardio;
        o.exercises = Array.from({ length: 20 }, (_, i) => [bench(i), bench(i, 1)]).flat();
        o.cardio = Array.from({ length: 8 }, (_, i) => walking(i));
        const context = JSON.stringify(c.providerContext);
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
            id: "synthetic-full-workout", object: "chat.completion", created: 1, model: GROQ_MODEL,
            choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(o) } }],
            // Synthetic usage only, not measured tokenization or proof of live model capacity.
            usage: { prompt_tokens: 3000, completion_tokens: 8000, total_tokens: 11000 },
        }));
        const provider = createGroqProvider({ GROQ_API_KEY: "synthetic-not-a-real-key" }, { fetch });
        await expect(provider.generateStructured({ ...workoutRecommendationRequest(), context }))
            .rejects.toMatchObject({ code: "USAGE_BUDGET_EXCEEDED" });
        expect(fetch).toHaveBeenCalledTimes(1);
        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.messages[1].content).toBe(context);
        expect(body.max_completion_tokens).toBe(AI_REQUEST_BUDGET.maxCompletionTokens);
        // All alternatives remain structurally supported; the free-tier cap
        // deliberately does not promise a maximum-sized live response will fit.
        expect(validateWorkoutRecommendation(o, c)).toEqual(o);
    });

    it("accepts complete no-target recommendations with explicitly null metrics", () => {
        const output = response();
        output.exercises = output.exercises.map(r => ({ ...r, action: "no-target", targets: targets() }));
        output.cardio = output.cardio.map(r => ({ ...r, action: "no-target", targets: enduranceTargets() }));
        expect(validateWorkoutRecommendation(output, prepared())).toEqual(output);
    });

    it("accepts strength-only and cardio-only workouts without requiring a fabricated category", () => {
        const c = prepared(), o = response();
        c.providerContext.upcomingWorkout.slots = []; o.exercises = [];
        expect(validateWorkoutRecommendation(o, c).exercises).toEqual([]);
        const c2 = prepared(), o2 = response();
        c2.providerContext.upcomingWorkout.cardio = []; o2.cardio = [];
        expect(validateWorkoutRecommendation(o2, c2).cardio).toEqual([]);
    });

    it.each([
        withExercise(r => { r.slotIndex = -1; }),
        withExercise(r => { r.optionIndex = 99; }),
        withExercise(r => { r.exerciseRef = "exercise2"; }),
        withExercise(r => { r.exerciseRef = "private-slug"; }),
        withExercise(r => { r.trackingType = TrackingType.REPS; }),
        withExercise(r => { r.perSide = true; }),
        { ...response(), exercises: [bench(), bench(), bench(1)] },
        { ...response(), exercises: [bench(), pushup()] },
        { ...response(), cardio: [walking()] },
        { ...response(), cardio: [walking(), walking()] },
        { ...response(), cardio: [{ ...walking(), type: CardioType.RUNNING }, walking(1)] },
    ])("rejects missing, duplicate, foreign and mismatched planned targets (%#)", output => {
        expectInvalid(output, "INVALID_TARGET");
    });

    it("requires the local-only exercise mapping", () => {
        const c = prepared();
        delete c.localOnly.exercises.exercise1;
        expectInvalid(response(), "INVALID_TARGET", c);
    });

    it.each([
        withExercise(r => { r.evidenceRefs = ["ev999"]; }),
        withExercise(r => { r.evidenceRefs = ["ev3"]; }),
        withExercise(r => { r.usesSelfReportedStrength = true; }),
        withExercise(r => { r.targets.equipmentContextRef = "equipment999"; }),
        withExercise(r => { r.targets.bandRef = "band999"; }),
        { ...response(), cardio: [{ ...walking(), evidenceRefs: ["ev1"] }, walking(1)] },
        { ...response(), exercises: [bench(), { ...pushup(), targets: { ...pushup().targets, equipmentContextRef: "equipment1" } }, bench(1)] },
    ])("rejects fabricated or unrelated supporting evidence (%#)", output => {
        expectInvalid(output, "INVALID_EVIDENCE");
    });

    it("allows shared feedback references and matching equipment references, not raw IDs", () => {
        const o = withExercise(r => { r.targets.equipmentContextRef = "equipment1"; r.evidenceRefs.push("ev4"); });
        expect(validateWorkoutRecommendation(o, prepared())).toEqual(o);
        const c = prepared();
        delete c.localOnly.evidence.ev1;
        expectInvalid(o, "INVALID_EVIDENCE", c);
    });

    it.each([
        withExercise(r => { r.targets.load!.min = -2; }),
        withExercise(r => { r.targets.load!.min = 80; }),
        withExercise(r => { r.targets.reps = { min: 0, max: 5 }; }),
        withExercise(r => { r.targets.sets = 0; }),
        withExercise(r => { r.targets.restSeconds = -1; }),
        withExercise(r => { r.targets.assistanceLevel = { min: -1, max: 0 }; }),
        withExercise(r => { r.targets.durationSeconds = { min: 10, max: 20 }; }),
        withExercise(r => { r.targets.load!.implementCount = 3; }),
        withExercise(r => { r.targets.load!.basis = WorkoutLoadBasis.DUMBBELL; }),
        withExercise(r => { r.targets.load!.basis = WorkoutLoadBasis.ADDED; }),
        withExercise(r => { r.targets.load!.basis = WorkoutLoadBasis.ASSISTANCE; }),
        withExercise(r => { r.action = "no-target"; }),
        { ...response(), cardio: [{ ...walking(), targets: { ...enduranceTargets(), paceSecondsPerKm: { min: 0, max: 5 } } }, walking(1)] },
        { ...response(), cardio: [{ ...walking(), action: "no-target" }, walking(1)] },
    ])("rejects invalid numeric representations or incompatible fields (%#)", output => {
        expectInvalid(output, "INVALID_METRICS");
    });

    it("supports bodyweight assistance and timed calisthenics without treating assistance as external weight", () => {
        const o = response();
        o.exercises[1].targets.load = { ...benchReading(), basis: WorkoutLoadBasis.ASSISTANCE };
        o.exercises[1].targets.durationSeconds = { min: 10, max: 20 };
        expect(validateWorkoutRecommendation(o, prepared())).toEqual(o);
        o.exercises[1].targets.assistanceLevel = { min: 1, max: 2 };
        expectInvalid(o, "INVALID_METRICS");
        o.exercises[1].targets.assistanceLevel = null;
        o.exercises[1].targets.load.basis = WorkoutLoadBasis.TOTAL;
        expectInvalid(o, "INVALID_METRICS");
    });

    it.each([
        [TrackingType.DURATION, { durationSeconds: { min: 20, max: 30 } }, Equipment.BODYWEIGHT, ExerciseType.MOBILITY],
        [TrackingType.WEIGHT_DURATION, { load: benchReading(), durationSeconds: { min: 20, max: 30 } }, Equipment.KETTLEBELL, ExerciseType.COMPOUND],
        [TrackingType.DURATION_DISTANCE, { durationSeconds: { min: 20, max: 30 }, distanceKm: { min: 1, max: 2 } }, Equipment.TREADMILL, ExerciseType.CARDIO],
        [TrackingType.DURATION_RESISTANCE, { durationSeconds: { min: 20, max: 30 }, resistance: { min: 1, max: 2 } }, Equipment.STATIONARY_BIKE, ExerciseType.CARDIO],
        [TrackingType.RESISTANCE_REPS, { reps: { min: 6, max: 8 }, resistance: { min: 1, max: 2 }, bandRef: "band1" }, Equipment.RESISTANCE_BAND, ExerciseType.ISOLATION],
    ] as const)("supports tracking mode %s", (trackingType, metrics, equipment, exerciseType) => {
        const o = response(), c = prepared();
        Object.assign(c.providerContext.exercises[0], { trackingType, equipment, exerciseType });
        for (const r of [o.exercises[0], o.exercises[2]]) {
            r.trackingType = trackingType; r.targets = { ...targets(), ...metrics };
        }
        expect(validateWorkoutRecommendation(o, c)).toEqual(o);
    });
});
