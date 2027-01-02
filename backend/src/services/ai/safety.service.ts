import { createHash } from "node:crypto";
import { requireAIConsent, type AIConsentSnapshot } from "./consent.service.ts";
import { buildUpcomingWorkoutContext } from "./context.builder.ts";
import { AIContextError, resolveUpcomingAIWorkout, sameAIWorkoutTarget, type AIWorkoutTarget } from "./workoutTarget.ts";
import { AI_CHECK_IN_FORM, AI_CHECK_IN_TTL_MS, AISafetyError, assertAIReadiness } from "./safety.policy.ts";

export type PreparedAIWorkout = Awaited<ReturnType<typeof buildUpcomingWorkoutContext>>;

// A server-only receipt bound to the exact object created in this request.
// Weak keys avoid persistent health data or a reusable browser authorization.
// Neither answers nor a "clearance" flag are kept. Only the authorized projection,
// consent identity, target, expiry and single-use state live here.
type Receipt = {
    owner: string;
    consent: AIConsentSnapshot;
    target: AIWorkoutTarget;
    context: string;
    localContextHash: string;
    receivedAt: number;
    used: boolean;
};
const receipts = new WeakMap<PreparedAIWorkout, Receipt>();

async function resolveTarget(owner: string) {
    try {
        return (await resolveUpcomingAIWorkout(owner)).target;
    } catch (error) {
        if (error instanceof AIContextError && error.code === "NO_UPCOMING_WORKOUT")
            throw new AISafetyError("NO_UPCOMING_WORKOUT");
        throw new AISafetyError("CHECK_IN_UNAVAILABLE");
    }
}

// A lightweight authenticated form. A form fetch does not authorize anything.
export async function getAICheckInForm(owner: string) {
    await requireAIConsent(owner);
    return { form: AI_CHECK_IN_FORM, target: await resolveTarget(owner) };
}

// Future generation route must call this function directly with the inline,
// current check-in. Do not accept a browser-generated receipt or reuse earlier
// answers. Consent and local safety are checked before history/context reads.
export async function prepareCheckedWorkoutContext(owner: string, input: unknown) {
    const receivedAt = Date.now();
    const consent = await requireAIConsent(owner);
    const requestedTarget = assertAIReadiness(input);
    const target = await resolveTarget(owner);
    if (!sameAIWorkoutTarget(requestedTarget, target)) throw new AISafetyError("CHECK_IN_TARGET_CHANGED");

    freshness(receivedAt);
    const prepared = await buildUpcomingWorkoutContext(owner);
    if (!sameAIWorkoutTarget(target, prepared.localOnly.target)) throw new AISafetyError("CHECK_IN_TARGET_CHANGED");
    await requireAIConsent(owner, consent);
    freshness(receivedAt);

    receipts.set(prepared, {
        owner, consent: { ...consent }, target: { ...target },
        // Never serialize localOnly or any check-in inputs. Capture the exact
        // builder projection now rather than accepting a caller's context string.
        context: JSON.stringify(prepared.providerContext), localContextHash: localHash(prepared), receivedAt, used: false,
    });
    return { prepared, consent };
}

function freshness(receivedAt: number) {
    const age = Date.now() - receivedAt;
    if (age < 0 || age >= AI_CHECK_IN_TTL_MS) throw new AISafetyError("CHECK_IN_EXPIRED");
}

function localHash(prepared: PreparedAIWorkout) {
    return createHash("sha256").update(JSON.stringify(prepared.localOnly)).digest("hex");
}

function receiptFor(owner: string, consent: AIConsentSnapshot, prepared: PreparedAIWorkout) {
    const receipt = prepared && receipts.get(prepared);
    if (!receipt || receipt.owner !== owner || !consent || consent.owner !== owner ||
        receipt.consent.revision !== consent.revision || receipt.consent.disclosureVersion !== consent.disclosureVersion)
        throw new AISafetyError("CHECK_IN_REQUIRED");
    freshness(receipt.receivedAt);
    if (!prepared.localOnly?.target || !sameAIWorkoutTarget(receipt.target, prepared.localOnly.target))
        throw new AISafetyError("CHECK_IN_TARGET_CHANGED");
    // Future orchestrators must not enrich or rewrite a prepared context after
    // authorization. Any change (including local evidence mappings) needs a
    // fresh checked preparation, so validation uses exactly what was sent.
    try {
        if (JSON.stringify(prepared.providerContext) !== receipt.context || localHash(prepared) !== receipt.localContextHash)
            throw new AISafetyError("CHECK_IN_CONTEXT_CHANGED");
    } catch { throw new AISafetyError("CHECK_IN_CONTEXT_CHANGED"); }
    return receipt;
}

// Consume exactly once immediately before the provider call. Re-resolve the
// scheduled occurrence; two concurrent consumers cannot both pass consumption.
export async function consumeCheckedWorkoutContext(owner: string, consent: AIConsentSnapshot, prepared: PreparedAIWorkout) {
    const receipt = receiptFor(owner, consent, prepared);
    if (receipt.used) throw new AISafetyError("CHECK_IN_USED");
    const current = await resolveTarget(owner);
    if (!sameAIWorkoutTarget(current, receipt.target)) throw new AISafetyError("CHECK_IN_TARGET_CHANGED");
    receiptFor(owner, consent, prepared);
    if (receipt.used) throw new AISafetyError("CHECK_IN_USED");
    receipt.used = true;
    return receipt.context;
}

// Synchronous last check after the awaited consent read, so a slow database
// response cannot let an expired receipt reach transport (or return as output).
export function checkedContextForInference(owner: string, consent: AIConsentSnapshot, prepared: PreparedAIWorkout) {
    const receipt = receiptFor(owner, consent, prepared);
    if (!receipt.used) throw new AISafetyError("CHECK_IN_REQUIRED");
    return receipt.context;
}

// Discard in-flight results when the receipt ages out or the workout changed.
// The orchestrator must still recheck current context before any eventual save.
export async function revalidateCheckedWorkoutContext(owner: string, consent: AIConsentSnapshot, prepared: PreparedAIWorkout) {
    const receipt = receiptFor(owner, consent, prepared);
    if (!receipt.used) throw new AISafetyError("CHECK_IN_REQUIRED");
    if (!sameAIWorkoutTarget(await resolveTarget(owner), receipt.target)) throw new AISafetyError("CHECK_IN_TARGET_CHANGED");
    receiptFor(owner, consent, prepared);
}
