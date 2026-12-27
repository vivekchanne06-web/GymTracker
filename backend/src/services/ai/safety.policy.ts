import { isObjectIdOrHexString } from "mongoose";
import { isLocalDate } from "../../utils/workoutDate.ts";
import type { AIWorkoutTarget } from "./workoutTarget.ts";

export const AI_CHECK_IN_VERSION = "workout-check-in-v1";
// Internal receipt freshness limit, not a medical or workout-readiness threshold.
export const AI_CHECK_IN_TTL_MS = 5 * 60 * 1000;

const symptomQuestions = [
    { key: "chestPainOrPressure", label: "Chest pain, pressure or tightness" },
    { key: "unusualBreathlessness", label: "Unusual shortness of breath" },
    { key: "dizzinessOrFaintness", label: "Dizziness, faintness or fainting" },
    { key: "significantPainOrInjury", label: "Significant pain or an injury that concerns you" },
    { key: "otherConcerningSymptoms", label: "Feeling unwell or any other concerning symptom" },
] as const;
const symptomOptions = ["no", "yes", "unsure"] as const;
const fatigueOptions = ["low", "moderate", "high", "unsure"] as const;
const recoveryOptions = ["good", "fair", "poor", "unsure"] as const;

export const AI_CHECK_IN_FORM = {
    version: AI_CHECK_IN_VERSION,
    introduction: "Answer about how you feel now, not how you felt in a previous workout. This is required for each new AI recommendation and is not medical clearance. Manual workout tracking remains available.",
    fatigue: { label: "Current fatigue", options: fatigueOptions },
    recovery: { label: "Current perceived recovery", options: recoveryOptions },
    symptoms: { questions: symptomQuestions, options: symptomOptions },
    privacy: "Your check-in answers are evaluated for this request only. They are not saved or shared with the AI provider.",
} as const;

const responses = {
    CHECK_IN_REQUIRED: { status: 400, message: "Complete a current safety check-in for this AI recommendation." },
    INVALID_CHECK_IN: { status: 400, message: "Invalid or incomplete safety check-in." },
    CHECK_IN_VERSION_CHANGED: { status: 409, message: "The safety check-in form changed. Review and answer the current form." },
    CHECK_IN_CONTEXT_CHANGED: { status: 409, message: "The recommendation context changed. Complete a new check-in." },
    CHECK_IN_TARGET_CHANGED: { status: 409, message: "The upcoming workout changed. Review it and complete a new check-in." },
    CHECK_IN_EXPIRED: { status: 409, message: "The safety check-in is no longer current. Complete a new check-in." },
    CHECK_IN_USED: { status: 409, message: "Complete a new safety check-in before generating another recommendation." },
    CHECK_IN_UNCONFIRMED: { status: 422, message: "AI recommendations are paused because your check-in is uncertain. Do not rely on AI for clearance; seek appropriate medical advice if you are concerned." },
    CHECK_IN_CONCERN: { status: 422, message: "AI recommendations are paused because you reported a concerning symptom. Do not use AI to decide whether to exercise; seek appropriate medical advice. For severe or urgent symptoms, contact local emergency services." },
    CHECK_IN_READINESS_DEFERRED: { status: 422, message: "AI recommendations are paused because you reported high fatigue or poor recovery. Reassess how you feel before requesting a new recommendation." },
    CHECK_IN_UNAVAILABLE: { status: 503, message: "The AI safety check-in is temporarily unavailable." },
    NO_UPCOMING_WORKOUT: { status: 409, message: "No scheduled upcoming workout is available for an AI recommendation." },
} as const;
export class AISafetyError extends Error {
    readonly status: number;
    constructor(readonly code: keyof typeof responses) {
        super(responses[code].message);
        this.name = "AISafetyError";
        this.status = responses[code].status;
    }
}
type SymptomAnswer = typeof symptomOptions[number];
export type AIReadinessCheckIn = {
    version: typeof AI_CHECK_IN_VERSION;
    target: AIWorkoutTarget;
    fatigue: typeof fatigueOptions[number];
    recovery: typeof recoveryOptions[number];
    symptoms: Record<typeof symptomQuestions[number]["key"], SymptomAnswer>;
};

function exactObject(value: unknown, required: readonly string[]): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value) &&
        Object.keys(value).length === required.length && required.every(key => Object.hasOwn(value, key));
}
function known<T extends string>(value: unknown, choices: readonly T[]): value is T {
    return typeof value === "string" && (choices as readonly string[]).includes(value);
}

export function parseAIReadinessCheckIn(input: unknown): AIReadinessCheckIn {
    if (input === undefined || input === null) throw new AISafetyError("CHECK_IN_REQUIRED");
    if (!exactObject(input, ["version", "target", "fatigue", "recovery", "symptoms"]))
        throw new AISafetyError("INVALID_CHECK_IN");
    const { version, target, fatigue, recovery, symptoms } = input;
    if (typeof version !== "string" || version.length < 1 || version.length > 80) throw new AISafetyError("INVALID_CHECK_IN");
    if (version !== AI_CHECK_IN_VERSION) throw new AISafetyError("CHECK_IN_VERSION_CHANGED");
    if (!exactObject(target, ["programId", "dayId", "planVersion", "scheduledDate"]) ||
        typeof target.programId !== "string" || !isObjectIdOrHexString(target.programId) ||
        typeof target.dayId !== "string" || !isObjectIdOrHexString(target.dayId) ||
        typeof target.planVersion !== "number" || !Number.isSafeInteger(target.planVersion) || target.planVersion < 0 ||
        !isLocalDate(target.scheduledDate) ||
        !known(fatigue, fatigueOptions) || !known(recovery, recoveryOptions) ||
        !exactObject(symptoms, symptomQuestions.map(q => q.key)) ||
        !Object.values(symptoms).every(answer => known(answer, symptomOptions)))
        throw new AISafetyError("INVALID_CHECK_IN");

    // Copy only the explicit fields. Do not retain/log request objects.
    return {
        version, target: { programId: target.programId, dayId: target.dayId, planVersion: target.planVersion, scheduledDate: target.scheduledDate },
        fatigue, recovery, symptoms: Object.fromEntries(symptomQuestions.map(q => [q.key, symptoms[q.key]])) as AIReadinessCheckIn["symptoms"],
    };
}

// Intentionally conservative local availability rules. These are not clinical
// diagnoses or a mathematical progression engine. Even a passing check-in
// only permits an AI request, never certifies that exercising is safe.
export function assertAIReadiness(input: unknown): AIWorkoutTarget {
    const checkIn = parseAIReadinessCheckIn(input);
    const answers = Object.values(checkIn.symptoms);
    if (answers.includes("yes")) throw new AISafetyError("CHECK_IN_CONCERN");
    if (answers.includes("unsure") || checkIn.fatigue === "unsure" || checkIn.recovery === "unsure")
        throw new AISafetyError("CHECK_IN_UNCONFIRMED");
    if (checkIn.fatigue === "high" || checkIn.recovery === "poor") throw new AISafetyError("CHECK_IN_READINESS_DEFERRED");
    return checkIn.target;
}
