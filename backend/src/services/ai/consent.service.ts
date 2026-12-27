import { isObjectIdOrHexString } from "mongoose";
import User from "../../models/user.model.ts";
import { UserStatus, type AIRecommendationConsent } from "../../types/user.types.ts";
import {
    AI_CONSENT_DISCLOSURE, AI_CONSENT_VERSION, AIConsentError, consentStatus,
    isStoredAIConsent, parseAIConsentGrant,
} from "./consent.policy.ts";

function ownerFilter(owner: string) {
    if (typeof owner !== "string" || !isObjectIdOrHexString(owner)) throw new AIConsentError("ACCOUNT_UNAVAILABLE");
    return { _id: owner, status: UserStatus.ACTIVE };
}

function readRecord(value: unknown): AIRecommendationConsent | undefined {
    if (value === undefined) return undefined;
    if (!isStoredAIConsent(value)) throw new AIConsentError("UNAVAILABLE");
    return value;
}

async function readConsent(owner: string) {
    const filter = ownerFilter(owner);
    const user = await User.findOne(filter).select("aiRecommendationConsent").lean()
        .catch(() => { throw new AIConsentError("UNAVAILABLE"); });
    if (!user) throw new AIConsentError("ACCOUNT_UNAVAILABLE");
    return readRecord(user.aiRecommendationConsent);
}

function nextRevision(record?: AIRecommendationConsent) {
    const next = (record?.revision ?? 0) + 1;
    if (!Number.isSafeInteger(next)) throw new AIConsentError("UNAVAILABLE");
    return next;
}

// Atomic owner/status + revision compare-and-set. No upsert, so deletion or
// suspension cannot be bypassed by a late consent write.
async function updateConsent(owner: string, previous: AIRecommendationConsent | undefined, next: AIRecommendationConsent) {
    const filter = {
        ...ownerFilter(owner),
        ...(previous ? { "aiRecommendationConsent.revision": previous.revision } :
            { aiRecommendationConsent: { $exists: false } }),
    };
    const result = await User.findOneAndUpdate(filter, { $set: { aiRecommendationConsent: next } },
        { returnDocument: "after", runValidators: true }).select("aiRecommendationConsent").lean()
        .catch(() => { throw new AIConsentError("UNAVAILABLE"); });
    if (!result) return null;
    // The update should always contain the just-written consent record.
    const record = readRecord(result.aiRecommendationConsent);
    if (!record || record.revision !== next.revision) throw new AIConsentError("UNAVAILABLE");
    return record;
}

function view(record?: AIRecommendationConsent) {
    return { disclosure: AI_CONSENT_DISCLOSURE, state: consentStatus(record) };
}

export async function getAIConsent(owner: string) {
    return view(await readConsent(owner));
}

export async function grantAIConsent(owner: string, input: unknown) {
    const { expectedRevision } = parseAIConsentGrant(input);
    const prior = await readConsent(owner);
    if ((prior?.revision ?? 0) !== expectedRevision) throw new AIConsentError("STATE_CHANGED");
    if (consentStatus(prior).enabled) return view(prior);
    const updated = await updateConsent(owner, prior, {
        revision: nextRevision(prior), disclosureVersion: AI_CONSENT_VERSION, grantedAt: new Date(), revokedAt: null,
    });
    if (!updated) throw new AIConsentError("STATE_CHANGED");
    return view(updated);
}

export async function revokeAIConsent(owner: string) {
    // A disable request wins a race against an old grant. Even an account that
    // never opted in gets a revisioned revocation tombstone, so an old revision-0
    // request cannot enable AI after the disable. Every explicit revoke advances
    // the revision, including repeated revocations. Bounded CAS retries handle races.
    for (let attempt = 0; attempt < 3; attempt++) {
        const prior = await readConsent(owner);
        const updated = await updateConsent(owner, prior, {
            revision: nextRevision(prior),
            disclosureVersion: prior?.disclosureVersion ?? null, grantedAt: prior?.grantedAt ?? null,
            revokedAt: new Date(),
        });
        if (updated) return view(updated);
    }
    throw new AIConsentError("STATE_CHANGED");
}

// Server-only snapshot. Never send this to Groq or accept it from the browser.
// The future generation flow must check before preparing context, recheck with
// this snapshot immediately before external inference and again before saving or
// presenting its result. Revoking/regranting invalidates an earlier snapshot.
export type AIConsentSnapshot = { readonly owner: string; readonly disclosureVersion: string; readonly revision: number };

export async function requireAIConsent(owner: string, previous?: AIConsentSnapshot): Promise<AIConsentSnapshot> {
    const consent = await readConsent(owner);
    if (!consent || !consentStatus(consent).enabled) throw new AIConsentError("CONSENT_REQUIRED");
    const snapshot = { owner, disclosureVersion: AI_CONSENT_VERSION, revision: consent.revision } as const;
    if (previous && (previous.owner !== owner || previous.disclosureVersion !== snapshot.disclosureVersion ||
        previous.revision !== snapshot.revision)) throw new AIConsentError("STATE_CHANGED");
    return snapshot;
}
