import { TrackingType } from "../../types/exercise.types.ts";
import { CardioType } from "../../types/workoutPlan.types.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import { AI_CONTEXT_LIMITS } from "./context.builder.ts";

// Only the small strict-JSON-Schema subset used here. Keep every property required
// (unknown/inapplicable values are null) and disallow extra keys at every depth.
type Schema =
    | { type: "object"; properties: Record<string, Schema>; required: readonly string[]; additionalProperties: false }
    | { type: "array"; items: Schema }
    | { type: "string"; enum?: readonly string[] }
    | { type: "integer" | "number" | "boolean" | "null" }
    | { anyOf: readonly Schema[] };

function object<const P extends Record<string, Schema>>(properties: P) {
    return { type: "object", properties, required: Object.keys(properties), additionalProperties: false } as const;
}
const array = <const S extends Schema>(items: S) => ({ type: "array", items } as const);
const nullable = <const S extends Schema>(value: S) => ({ anyOf: [value, { type: "null" }] } as const);
const enumeration = <const V extends readonly string[]>(values: V) => ({ type: "string", enum: values } as const);
const string = { type: "string" } as const;
const integer = { type: "integer" } as const;
const number = { type: "number" } as const;
const bool = { type: "boolean" } as const;
const range = <const S extends typeof integer | typeof number>(metric: S) => object({ min: metric, max: metric });

export const RECOMMENDATION_SCHEMA_NAME = "gymtracker_workout_recommendation_v1";
export const RECOMMENDATION_SCHEMA_VERSION = "workout-targets-v1";
export const recommendationActions = [
    "increase-load", "increase-reps", "maintain", "reduce-load", "reduce-reps",
    "adjust-rest", "adjust-sets", "adjust-endurance", "deload", "collect-data", "adjust", "no-target",
] as const;

const shared = {
    action: enumeration(recommendationActions),
    reason: string,
    evidenceRefs: array(string),
    limitations: array(string),
    safetyNotes: array(string),
};
const enduranceMetrics = {
    durationSeconds: nullable(range(integer)),
    distanceKm: nullable(range(number)),
    speedKmh: nullable(range(number)),
    paceSecondsPerKm: nullable(range(number)),
    inclinePercent: nullable(range(number)),
    resistance: nullable(range(number)),
};
const exerciseTargets = object({
    load: nullable(object({
        min: number, max: number, unit: enumeration(["kg", "lb"]),
        basis: enumeration(Object.values(WorkoutLoadBasis)), implementCount: nullable(integer),
    })),
    reps: nullable(range(integer)),
    sets: nullable(integer),
    restSeconds: nullable(integer),
    ...enduranceMetrics,
    assistanceLevel: nullable(range(number)),
    equipmentContextRef: nullable(string),
    bandRef: nullable(string),
});

export const RECOMMENDATION_SCHEMA = object({
    schemaVersion: enumeration([RECOMMENDATION_SCHEMA_VERSION]),
    exercises: array(object({
        slotIndex: integer, optionIndex: integer, exerciseRef: string,
        trackingType: enumeration(Object.values(TrackingType)), perSide: bool,
        targets: exerciseTargets, usesSelfReportedStrength: bool,
        ...shared,
    })),
    cardio: array(object({
        cardioIndex: integer, type: enumeration(Object.values(CardioType)),
        targets: object(enduranceMetrics), ...shared,
    })),
    // Advisory text only, never an executable plan modification.
    optionalSuggestions: array(string),
});

// Derive the TypeScript output type from exactly the schema provided to Groq.
type Infer<S> =
    S extends { anyOf: readonly (infer V)[] } ? Infer<V> :
    S extends { type: "object"; properties: infer P } ? { -readonly [K in keyof P]: Infer<P[K]> } :
    S extends { type: "array"; items: infer V } ? Infer<V>[] :
    S extends { type: "string"; enum: readonly (infer E)[] } ? E :
    S extends { type: "string" } ? string :
    S extends { type: "integer" | "number" } ? number :
    S extends { type: "boolean" } ? boolean : null;

export type WorkoutRecommendationOutput = Infer<typeof RECOMMENDATION_SCHEMA>;
export type ExerciseRecommendation = WorkoutRecommendationOutput["exercises"][number];
export type CardioRecommendation = WorkoutRecommendationOutput["cardio"][number];

export class RecommendationValidationError extends Error {
    constructor(readonly code: "INVALID_STRUCTURE" | "INVALID_TARGET" | "INVALID_EVIDENCE" | "INVALID_METRICS" | "INSUFFICIENT_EVIDENCE" | "UNSAFE_TARGET") {
        // Never include model text, raw values, IDs or context in error messages.
        super("The AI workout recommendation is invalid.");
        this.name = "RecommendationValidationError";
    }
}

// Bounded validation of this schema subset, independent of the provider promise
// of strict output. Business limits are not encoded as vendor-specific keywords.
const MAX_ARRAY_ITEMS = AI_CONTEXT_LIMITS.exerciseOptions + AI_CONTEXT_LIMITS.cardioOptions;
const MAX_TEXT_LENGTH = 320;
function matches(value: unknown, schema: Schema): boolean {
    if ("anyOf" in schema) return schema.anyOf.some(s => matches(value, s));
    switch (schema.type) {
        case "object": {
            if (!value || typeof value !== "object" || Array.isArray(value)) return false;
            return Object.keys(value).length === schema.required.length &&
                schema.required.every(key => Object.hasOwn(value, key) &&
                    matches((value as Record<string, unknown>)[key], schema.properties[key]));
        }
        case "array":
            return Array.isArray(value) && value.length <= MAX_ARRAY_ITEMS &&
                // JSON has no holes; don't allow sparse arrays from an alternative transport.
                Array.from(value).every(v => matches(v, schema.items));
        case "string":
            return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_TEXT_LENGTH &&
                !/[\u0000-\u001f\u007f]/.test(value) && (!schema.enum || schema.enum.includes(value));
        case "integer":
            return typeof value === "number" && Number.isSafeInteger(value);
        case "number":
            return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
        case "boolean":
            return typeof value === "boolean";
        case "null":
            return value === null;
    }
}

function boundedAdvice(value: { evidenceRefs: string[]; limitations: string[]; safetyNotes: string[] }) {
    return value.evidenceRefs.length <= 6 && new Set(value.evidenceRefs).size === value.evidenceRefs.length &&
        value.limitations.length <= 3 && value.safetyNotes.length <= 3;
}

// This parser checks only format and basic bounds. A separate context/safety
// gate must run before any result can be stored, displayed or used.
export function parseWorkoutRecommendation(value: unknown): WorkoutRecommendationOutput {
    if (!matches(value, RECOMMENDATION_SCHEMA)) throw new RecommendationValidationError("INVALID_STRUCTURE");
    const result = value as WorkoutRecommendationOutput;
    if (result.exercises.length > AI_CONTEXT_LIMITS.exerciseOptions ||
        result.cardio.length > AI_CONTEXT_LIMITS.cardioOptions ||
        result.optionalSuggestions.length > 3 ||
        ![...result.exercises, ...result.cardio].every(boundedAdvice))
        throw new RecommendationValidationError("INVALID_STRUCTURE");
    return result;
}
