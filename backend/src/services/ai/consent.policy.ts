import { createHash } from "node:crypto";
import type { AIRecommendationConsent } from "../../types/user.types.ts";
import { GROQ_MODEL } from "./provider.ts";

// Keep the human-readable version prefix; derive a fingerprint from the exact
// disclosure so any change to the terms or model invalidates old grants.
const disclosureContent = {
    provider: "Groq",
    model: GROQ_MODEL,
    purpose: "Generate optional personalized recommendations for an upcoming workout, guided coaching and optional program proposals.",
    dataShared: [
        "Selected coach question, structured preferences, activity level, session attendance, muscle exposure and relevant fitness goals, training experience and routine preferences, recognized equipment and upcoming workout targets, including owner-declared load increments and maximum available loads for planned equipment (request-local references only).",
        "Recent recorded exercise sets, lifetime performance summaries, cardio activity and relevant self-reported previous strength.",
        "Relevant workout feedback including fatigue, difficulty, discomfort severity and days since recorded workouts.",
        "Latest recorded body weight only when relevant to a planned bodyweight or calisthenics exercise.",
        "Previous recommendation targets, decisions and linked workout outcomes when relevant and supported.",
    ],
    dataExcluded: [
        "Account names, email addresses, authentication tokens, credentials and raw database identifiers.",
        "Raw personal notes, free-form profile or previous-strength text, custom exercise names and unrelated measurements.",
    ],
    processing: "Relevant fitness information will be sent to Groq for inference outside GymTracker and may be processed outside your country. Groq handles retention and usage under its published data controls; GymTracker does not promise zero retention.",
    providerDataPolicyUrl: "https://console.groq.com/docs/your-data",
    risks: "AI recommendations can be inaccurate or unsuitable. They are optional suggestions, not medical advice or a guarantee of results.",
    withdrawal: "You can revoke consent at any time. Revocation stops new authorized AI requests; it cannot recall data already transmitted or guarantee deletion by Groq. Manual workout tracking remains available.",
} as const;
const disclosureHash = createHash("sha256").update(JSON.stringify(disclosureContent)).digest("hex").slice(0, 24);
export const AI_CONSENT_VERSION = `gymtracker-groq-workout-v1-${disclosureHash}`;
export const AI_CONSENT_DISCLOSURE = { version: AI_CONSENT_VERSION, ...disclosureContent } as const;

const errorDetails = {
    INVALID_INPUT: { status: 400, message: "Invalid AI consent request." },
    VERSION_MISMATCH: { status: 409, message: "The AI consent disclosure changed. Review the current version." },
    STATE_CHANGED: { status: 409, message: "AI consent changed. Refresh its status and try again." },
    CONSENT_REQUIRED: { status: 403, message: "Explicit AI consent is required." },
    ACCOUNT_UNAVAILABLE: { status: 403, message: "Account is not active." },
    UNAVAILABLE: { status: 503, message: "AI consent is temporarily unavailable." },
} as const;

export class AIConsentError extends Error {
    readonly status: number;
    constructor(readonly code: keyof typeof errorDetails) {
        super(errorDetails[code].message);
        this.status = errorDetails[code].status;
        this.name = "AIConsentError";
    }
}

const versionPattern = /^[a-zA-Z0-9_-]{1,80}$/;
const validDate = (value: unknown): value is Date => value instanceof Date && Number.isFinite(value.getTime());

// Also validate persisted data on reads. An invalid or unknown record must
// never behave like a current grant (including data bypassing model validators).
export function isStoredAIConsent(value: unknown): value is AIRecommendationConsent {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const r = value as Partial<AIRecommendationConsent>;
    if (typeof r.revision !== "number" || !Number.isSafeInteger(r.revision) || r.revision < 1) return false;
    const hasGrant = typeof r.disclosureVersion === "string" && versionPattern.test(r.disclosureVersion) && validDate(r.grantedAt);
    const noGrant = r.disclosureVersion === null && r.grantedAt === null;
    return (hasGrant || noGrant) && (validDate(r.revokedAt) || (r.revokedAt === null && hasGrant));
}

export function parseAIConsentGrant(input: unknown) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new AIConsentError("INVALID_INPUT");
    const required = ["accepted", "disclosureVersion", "expectedRevision"];
    if (Object.keys(input).length !== required.length || !required.every(k => Object.hasOwn(input, k)))
        throw new AIConsentError("INVALID_INPUT");
    const { accepted, disclosureVersion, expectedRevision } = input as Record<string, unknown>;
    if (accepted !== true || typeof disclosureVersion !== "string" || !versionPattern.test(disclosureVersion) ||
        typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
        throw new AIConsentError("INVALID_INPUT");
    if (disclosureVersion !== AI_CONSENT_VERSION) throw new AIConsentError("VERSION_MISMATCH");
    return { expectedRevision };
}

export function consentStatus(record?: AIRecommendationConsent) {
    if (record !== undefined && !isStoredAIConsent(record)) throw new AIConsentError("UNAVAILABLE");
    const enabled = !!record && record.revokedAt === null && record.disclosureVersion === AI_CONSENT_VERSION;
    const status = !record ? "not-granted" : record.revokedAt !== null ? "revoked" : enabled ? "granted" : "renewal-required";
    return {
        enabled, status, revision: record?.revision ?? 0, acceptedVersion: record?.disclosureVersion ?? null,
        grantedAt: record?.grantedAt ?? null, revokedAt: record?.revokedAt ?? null,
    } as const;
}
