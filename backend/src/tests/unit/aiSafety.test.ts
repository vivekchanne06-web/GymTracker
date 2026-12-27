import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { AI_CHECK_IN_FORM, AI_CHECK_IN_TTL_MS, AI_CHECK_IN_VERSION, assertAIReadiness, parseAIReadinessCheckIn, type AIReadinessCheckIn } from "../../services/ai/safety.policy.ts";
import { getAICheckInForm, prepareCheckedWorkoutContext, checkedContextForInference, consumeCheckedWorkoutContext, revalidateCheckedWorkoutContext, type PreparedAIWorkout } from "../../services/ai/safety.service.ts";
import { AIContextError, resolveUpcomingAIWorkout, type AIWorkoutTarget } from "../../services/ai/workoutTarget.ts";
import { requireAIConsent } from "../../services/ai/consent.service.ts";
import { buildUpcomingWorkoutContext } from "../../services/ai/context.builder.ts";
import { AI_CONSENT_VERSION, AIConsentError } from "../../services/ai/consent.policy.ts";
import { generateConsentedStructured } from "../../services/ai/consented.provider.ts";
import { createGroqProvider } from "../../services/ai/groq.provider.ts";

vi.mock("../../services/ai/consent.service.ts");
vi.mock("../../services/ai/groq.provider.ts");
vi.mock("../../services/ai/workoutTarget.ts", async importOriginal => ({
    ...await importOriginal<typeof import("../../services/ai/workoutTarget.ts")>(), resolveUpcomingAIWorkout: vi.fn(),
}));
vi.mock("../../services/ai/context.builder.ts");

const owner = "100000000000000000000001";
const other = "100000000000000000000002";
const target: AIWorkoutTarget = { programId: "200000000000000000000001", dayId: "300000000000000000000001", planVersion: 0, scheduledDate: "2026-12-28" };
const snapshot = { owner, revision: 1, disclosureVersion: AI_CONSENT_VERSION };
const now = new Date("2026-12-27T10:00:00Z");
function answer(): AIReadinessCheckIn {
    return { version: AI_CHECK_IN_VERSION, target: { ...target }, fatigue: "moderate", recovery: "fair",
        symptoms: { chestPainOrPressure: "no", unusualBreathlessness: "no", dizzinessOrFaintness: "no", significantPainOrInjury: "no", otherConcerningSymptoms: "no" } };
}
function built(workoutTarget = target): PreparedAIWorkout {
    return {
        providerContext: { synthetic: "projected fitness context", feedback: { recent: [] } },
        localOnly: { target: { ...workoutTarget }, evidence: { ev1: { sessionId: "synthetic-local-only" } }, exercises: {}, bytes: 1 },
    } as unknown as PreparedAIWorkout;
}
function resolved(workoutTarget = target) {
    return { target: { ...workoutTarget } } as Awaited<ReturnType<typeof resolveUpcomingAIWorkout>>;
}
beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers(); vi.setSystemTime(now);
    vi.mocked(requireAIConsent).mockResolvedValue(snapshot);
    vi.mocked(resolveUpcomingAIWorkout).mockResolvedValue(resolved());
    vi.mocked(buildUpcomingWorkoutContext).mockImplementation(async () => built());
});
afterEach(() => vi.useRealTimers());

describe("required explicit current check-in policy", () => {
    it("publishes all required prompts without defaults, health clearance or provider data sharing", () => {
        expect(AI_CHECK_IN_FORM.symptoms.questions.map(q => q.key)).toEqual(Object.keys(answer().symptoms));
        expect(AI_CHECK_IN_FORM.symptoms.options).toEqual(["no", "yes", "unsure"]);
        expect(AI_CHECK_IN_FORM.privacy).toContain("not saved or shared");
        expect(AI_CHECK_IN_FORM.introduction).toContain("not medical clearance");
        expect(parseAIReadinessCheckIn(answer())).toEqual(answer());
        expect(assertAIReadiness(answer())).toEqual(target);
    });
    it.each([null, undefined])("rejects missing check-in %#", value => {
        expect(() => assertAIReadiness(value)).toThrow(expect.objectContaining({ code: "CHECK_IN_REQUIRED" }));
    });
    it.each([
        {}, [], "yes", { ...answer(), owner }, { ...answer(), acknowledgedAt: now }, { ...answer(), version: 1 },
        { ...answer(), version: "" }, { ...answer(), version: "v".repeat(81) },
        { ...answer(), target: null }, { ...answer(), target: { ...target, owner } },
        { ...answer(), target: { ...target, programId: "other" } }, { ...answer(), target: { ...target, programId: 1 } },
        { ...answer(), target: { ...target, dayId: "other" } }, { ...answer(), target: { ...target, dayId: null } },
        { ...answer(), target: { ...target, planVersion: -1 } }, { ...answer(), target: { ...target, planVersion: "0" } },
        { ...answer(), target: { ...target, planVersion: 0.5 } }, { ...answer(), target: { ...target, scheduledDate: "2026-02-30" } },
        { ...answer(), fatigue: true }, { ...answer(), fatigue: "default" }, { ...answer(), recovery: "default" },
        { ...answer(), symptoms: { ...answer().symptoms, chestPainOrPressure: false } },
        { ...answer(), symptoms: {} }, { ...answer(), symptoms: { ...answer().symptoms, notes: "sensitive text" } },
    ].map(value => [value]))("rejects incomplete, malformed, coerced or extra inputs %#", value => {
        expect(() => assertAIReadiness(value)).toThrow(expect.objectContaining({ code: "INVALID_CHECK_IN" }));
    });
    it("rejects a stale questionnaire version", () => {
        expect(() => assertAIReadiness({ ...answer(), version: "v0" })).toThrow(expect.objectContaining({ code: "CHECK_IN_VERSION_CHANGED" }));
    });
    it.each(AI_CHECK_IN_FORM.symptoms.questions.map(q => q.key))("blocks the whole new inference for reported %s", key => {
        const input = answer(); input.symptoms[key] = "yes";
        expect(() => assertAIReadiness(input)).toThrow(expect.objectContaining({ code: "CHECK_IN_CONCERN" }));
    });
    it.each([
        { ...answer(), symptoms: { ...answer().symptoms, dizzinessOrFaintness: "unsure" } },
        { ...answer(), fatigue: "unsure" }, { ...answer(), recovery: "unsure" },
    ])("blocks uncertain safety/readiness responses %#", input => {
        expect(() => assertAIReadiness(input)).toThrow(expect.objectContaining({ code: "CHECK_IN_UNCONFIRMED" }));
    });
    it.each([{ ...answer(), fatigue: "high" }, { ...answer(), recovery: "poor" }])("defers high fatigue or poor recovery %#", input => {
        expect(() => assertAIReadiness(input)).toThrow(expect.objectContaining({ code: "CHECK_IN_READINESS_DEFERRED" }));
    });
    it("prioritizes a reported concern even with another uncertain response", () => {
        expect(() => assertAIReadiness({ ...answer(), fatigue: "unsure", symptoms: { ...answer().symptoms, chestPainOrPressure: "yes" } }))
            .toThrow(expect.objectContaining({ code: "CHECK_IN_CONCERN" }));
    });
});

describe("checked preparation and single-use local authorization", () => {
    it("fetches the consented owner form with the server target but never scans exercise context", async () => {
        expect(await getAICheckInForm(owner)).toEqual({ form: AI_CHECK_IN_FORM, target });
        expect(requireAIConsent).toHaveBeenCalledWith(owner);
        expect(resolveUpcomingAIWorkout).toHaveBeenCalledWith(owner);
        expect(buildUpcomingWorkoutContext).not.toHaveBeenCalled();
    });
    it("blocks missing consent, missing answers and concerning symptoms before reading fitness history", async () => {
        vi.mocked(requireAIConsent).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        await expect(prepareCheckedWorkoutContext(owner, answer())).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        await expect(prepareCheckedWorkoutContext(owner, undefined)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        const unsafe = answer(); unsafe.symptoms.dizzinessOrFaintness = "yes";
        await expect(prepareCheckedWorkoutContext(owner, unsafe)).rejects.toMatchObject({ code: "CHECK_IN_CONCERN" });
        expect(resolveUpcomingAIWorkout).not.toHaveBeenCalled();
        expect(buildUpcomingWorkoutContext).not.toHaveBeenCalled();
    });
    it.each([new AIContextError("NO_UPCOMING_WORKOUT"), new Error("private internal error")])("fails closed when target resolution fails %#", async error => {
        vi.mocked(resolveUpcomingAIWorkout).mockRejectedValueOnce(error);
        await expect(getAICheckInForm(owner)).rejects.toMatchObject({ code: error instanceof AIContextError ? "NO_UPCOMING_WORKOUT" : "CHECK_IN_UNAVAILABLE" });
    });
    it("rejects target mismatch before scanning, or when context target changes during preparation", async () => {
        await expect(prepareCheckedWorkoutContext(owner, { ...answer(), target: { ...target, planVersion: 1 } })).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        await expect(prepareCheckedWorkoutContext(owner, { ...answer(), target: { ...target, programId: "200000000000000000000002" } })).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        expect(buildUpcomingWorkoutContext).not.toHaveBeenCalled();
        vi.mocked(buildUpcomingWorkoutContext).mockResolvedValueOnce(built({ ...target, scheduledDate: "2026-12-29" }));
        await expect(prepareCheckedWorkoutContext(owner, answer())).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
    });
    it("rechecks consent after context assembly, before authorizing a receipt", async () => {
        vi.mocked(requireAIConsent).mockResolvedValueOnce(snapshot).mockRejectedValueOnce(new AIConsentError("CONSENT_REQUIRED"));
        const p = built(); vi.mocked(buildUpcomingWorkoutContext).mockResolvedValueOnce(p);
        await expect(prepareCheckedWorkoutContext(owner, answer())).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        await expect(consumeCheckedWorkoutContext(owner, snapshot, p)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
    });
    it("returns only the built context and consent; the consumed projection excludes local refs and all check-in answers", async () => {
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, answer());
        expect(requireAIConsent).toHaveBeenNthCalledWith(2, owner, snapshot);
        expect(await consumeCheckedWorkoutContext(owner, consent, prepared)).toBe(JSON.stringify(prepared.providerContext));
        const serialized = JSON.stringify(prepared);
        expect(serialized).not.toContain("chestPainOrPressure");
        expect(serialized).not.toContain("recovery");
        expect(checkedContextForInference(owner, consent, prepared)).toBe(JSON.stringify(prepared.providerContext));
        await expect(revalidateCheckedWorkoutContext(owner, consent, prepared)).resolves.toBeUndefined();
        await expect(consumeCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_USED" });
    });
    it("rejects missing, forged, cross-owner, regranted or not-yet-consumed receipts", async () => {
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, answer());
        for (const p of [undefined as unknown as PreparedAIWorkout, structuredClone(prepared), built()]) {
            await expect(consumeCheckedWorkoutContext(owner, consent, p)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        }
        await expect(consumeCheckedWorkoutContext(other, { ...consent, owner: other }, prepared)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        await expect(consumeCheckedWorkoutContext(owner, undefined as unknown as typeof consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        await expect(consumeCheckedWorkoutContext(owner, { ...consent, revision: 2 }, prepared)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        await expect(consumeCheckedWorkoutContext(owner, { ...consent, disclosureVersion: "old" }, prepared)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        await expect(revalidateCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_REQUIRED" });
        expect(() => checkedContextForInference(owner, consent, prepared)).toThrow(expect.objectContaining({ code: "CHECK_IN_REQUIRED" }));
    });
    it("expires during assembly, before inference or while inference is in-flight", async () => {
        vi.mocked(buildUpcomingWorkoutContext).mockImplementationOnce(async () => { vi.setSystemTime(now.getTime() + AI_CHECK_IN_TTL_MS); return built(); });
        await expect(prepareCheckedWorkoutContext(owner, answer())).rejects.toMatchObject({ code: "CHECK_IN_EXPIRED" });
        vi.setSystemTime(now);
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, answer());
        vi.setSystemTime(now.getTime() + AI_CHECK_IN_TTL_MS);
        await expect(consumeCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_EXPIRED" });
        vi.setSystemTime(now);
        const next = await prepareCheckedWorkoutContext(owner, answer());
        await consumeCheckedWorkoutContext(owner, consent, next.prepared);
        vi.setSystemTime(now.getTime() + AI_CHECK_IN_TTL_MS);
        await expect(revalidateCheckedWorkoutContext(owner, consent, next.prepared)).rejects.toMatchObject({ code: "CHECK_IN_EXPIRED" });
        expect(() => checkedContextForInference(owner, consent, next.prepared)).toThrow(expect.objectContaining({ code: "CHECK_IN_EXPIRED" }));
        vi.setSystemTime(now.getTime() - 1000);
        await expect(consumeCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_EXPIRED" });
    });
    it("rejects a rescheduled/revised target or context mutation before or after inference", async () => {
        const first = await prepareCheckedWorkoutContext(owner, answer());
        vi.mocked(resolveUpcomingAIWorkout).mockResolvedValueOnce(resolved({ ...target, dayId: "300000000000000000000002" }));
        await expect(consumeCheckedWorkoutContext(owner, snapshot, first.prepared)).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        first.prepared.localOnly.target = { ...target, planVersion: 2 };
        await expect(consumeCheckedWorkoutContext(owner, snapshot, first.prepared)).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });

        const second = await prepareCheckedWorkoutContext(owner, answer());
        Object.assign(second.prepared.providerContext, { changed: true });
        await expect(consumeCheckedWorkoutContext(owner, snapshot, second.prepared)).rejects.toMatchObject({ code: "CHECK_IN_CONTEXT_CHANGED" });
        const third = await prepareCheckedWorkoutContext(owner, answer());
        await consumeCheckedWorkoutContext(owner, snapshot, third.prepared);
        vi.mocked(resolveUpcomingAIWorkout).mockResolvedValueOnce(resolved({ ...target, planVersion: 3 }));
        await expect(revalidateCheckedWorkoutContext(owner, snapshot, third.prepared)).rejects.toMatchObject({ code: "CHECK_IN_TARGET_CHANGED" });
        Object.assign(third.prepared.localOnly.evidence, { ev2: { sessionId: "new", revision: null } });
        await expect(revalidateCheckedWorkoutContext(owner, snapshot, third.prepared)).rejects.toMatchObject({ code: "CHECK_IN_CONTEXT_CHANGED" });
    });
    it("rejects even concurrently consumed receipts; one and only one can authorize transport", async () => {
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, answer());
        const outcomes = await Promise.allSettled([
            consumeCheckedWorkoutContext(owner, consent, prepared), consumeCheckedWorkoutContext(owner, consent, prepared),
        ]);
        expect(outcomes.filter(o => o.status === "fulfilled")).toHaveLength(1);
        const rejected = outcomes.find(o => o.status === "rejected") as PromiseRejectedResult;
        expect(rejected.reason).toMatchObject({ code: "CHECK_IN_USED" });
    });
    it("rechecks freshness and exact context after an awaited target lookup", async () => {
        const { prepared, consent } = await prepareCheckedWorkoutContext(owner, answer());
        vi.mocked(resolveUpcomingAIWorkout).mockImplementationOnce(async () => {
            vi.setSystemTime(now.getTime() + AI_CHECK_IN_TTL_MS);
            return resolved();
        });
        await expect(consumeCheckedWorkoutContext(owner, consent, prepared)).rejects.toMatchObject({ code: "CHECK_IN_EXPIRED" });
    });
});

describe("whole-workout budget with a real single-use check-in receipt", () => {
    it("checks the full authorized projection, not client/DTO byte metadata, and consumes a rejected receipt without external processing", async () => {
        const fake = built();
        const data = { synthetic: '"'.repeat(32_750) };
        Object.assign(fake, { providerContext: data });
        expect(Buffer.byteLength(JSON.stringify(data))).toBeLessThanOrEqual(64 * 1024);
        vi.mocked(buildUpcomingWorkoutContext).mockResolvedValueOnce(fake);
        const checked = await prepareCheckedWorkoutContext(owner, answer());
        await expect(generateConsentedStructured(owner, checked.consent, checked.prepared)).rejects.toMatchObject({ code: "REQUEST_BUDGET_EXCEEDED" });
        expect(createGroqProvider).not.toHaveBeenCalled();
        // No re-use even when the previous attempt failed before transport.
        await expect(generateConsentedStructured(owner, checked.consent, checked.prepared)).rejects.toMatchObject({ code: "CHECK_IN_USED" });
        expect(createGroqProvider).not.toHaveBeenCalled();
    });
});
