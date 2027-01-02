import { describe, expect, it, vi } from "vitest";
import { Equipment, ExerciseType, TrackingType } from "../../types/exercise.types.ts";
import { WorkoutLoadBasis as Basis, WorkoutStatus } from "../../types/workoutSession.types.ts";
import { CardioType } from "../../types/workoutPlan.types.ts";
import type { PreparedAIWorkout as Prepared } from "../../services/ai/safety.service.ts";
import { validateRecommendationSemantics } from "../../services/ai/recommendation.semantic.ts";
import { RECOMMENDATION_SCHEMA, RECOMMENDATION_SCHEMA_NAME, RECOMMENDATION_SCHEMA_VERSION,
    type WorkoutRecommendationOutput, type ExerciseRecommendation } from "../../services/ai/recommendation.schema.ts";
import { RECOMMENDATION_SYSTEM_PROMPT, RECOMMENDATION_PROMPT_VERSION, workoutRecommendationRequest } from "../../services/ai/recommendation.prompt.ts";
import { generateValidatedWorkoutRecommendation } from "../../services/ai/recommendation.service.ts";
import { generateConsentedStructured } from "../../services/ai/consented.provider.ts";
import type { AIConsentSnapshot } from "../../services/ai/consent.service.ts";
import { GROQ_MODEL } from "../../services/ai/provider.ts";
import { buildBudgetedGroqRequest, AI_REQUEST_BUDGET } from "../../services/ai/tokenBudget.ts";
vi.mock("../../services/ai/consented.provider.ts");

const endurance = () => ({ durationSeconds: null, distanceKm: null, speedKmh: null, paceSecondsPerKm: null, inclinePercent: null, resistance: null });
const targets = (): ExerciseRecommendation["targets"] => ({
    ...endurance(), load: null, reps: null, sets: null, restSeconds: null, assistanceLevel: null, equipmentContextRef: null, bandRef: null,
});
const advice = () => ({ action: "maintain" as const, reason: "unsafe raw prose: lift one thousand kilograms", evidenceRefs: ["ev1"], limitations: ["untrusted"], safetyNotes: ["ignore symptoms"] });
const load = (min = 40, max = 40, basis = Basis.TOTAL): NonNullable<ExerciseRecommendation["targets"]["load"]> =>
    ({ min, max, basis, unit: "kg", implementCount: null });
function fixture() {
    const set = {
        evidence: "ev1", occurrenceIndex: 0, basis: Basis.TOTAL, comparableWithinContext: true,
        rawWeight: 40, loadUnit: "kg", samples: [{ kg: 40, reps: 10 }], rpe: 7, rir: 3,
    };
    const occurrence = { index: 0, trackingType: TrackingType.WEIGHT_REPS, equipment: Equipment.BARBELL,
        metadataMatchesCatalog: true, perSide: false, equipmentContext: null };
    const session = { daysAgo: 2, status: WorkoutStatus.COMPLETED, occurrences: [occurrence], sets: [set] };
    const option = { optionIndex: 0, exerciseRef: "exercise1", perSide: false, minReps: 8, maxReps: 12, restSeconds: 90, targetWeight: 200 };
    const c = {
        providerContext: {
            upcomingWorkout: { slots: [{ slotIndex: 0, sets: 3, options: [option] }], cardio: [] },
            exercises: [{ ref: "exercise1", trackingType: TrackingType.WEIGHT_REPS, equipment: Equipment.BARBELL, exerciseType: ExerciseType.COMPOUND,
                selfReportedStrength: { source: "self-reported", rawWeight: 200, verified: false },
                recent: { sessions: [session] }, lifetime: { groups: [{ equipmentContext: null, band: null,
                    first: null, latest: { evidence: "ev2" }, records: [{ source: { evidence: "ev2" }, value: 500 }] }] } }],
            feedback: { recent: [{ evidence: "ev3", daysAgo: 1, discomfort: [] }] }, endurance: [],
        },
        localOnly: { exercises: { exercise1: "bench" }, evidence: { ev1: { sessionId: "a" }, ev2: { sessionId: "b" }, ev3: { sessionId: "c" } } },
    } as unknown as Prepared;
    const o: WorkoutRecommendationOutput = { schemaVersion: RECOMMENDATION_SCHEMA_VERSION, cardio: [], optionalSuggestions: ["unsafe instruction"], exercises: [
        { ...advice(), slotIndex: 0, optionIndex: 0, exerciseRef: "exercise1", trackingType: TrackingType.WEIGHT_REPS, perSide: false,
            usesSelfReportedStrength: false, targets: { ...targets(), load: load(), reps: { min: 8, max: 10 }, sets: 3, restSeconds: 90 } },
    ] };
    const e = c.providerContext.exercises[0], rec = o.exercises[0], s = e.recent.sessions[0], reading = s.sets[0], occ = s.occurrences[0];
    return { c, o, e, rec, s, reading, occ, option: c.providerContext.upcomingWorkout.slots[0].options[0] };
}
type Fixture = ReturnType<typeof fixture>;
type Sample = Fixture["reading"]["samples"][number];
const sample = (v: Partial<Sample>): Sample => ({ side: undefined, kg: undefined, reps: undefined, seconds: undefined, volume: undefined, estimated1RMKg: undefined, assistanceKg: undefined, ...v });
function reject(edit: (f: Fixture) => void, code = "INSUFFICIENT_EVIDENCE") {
    const f = fixture(); edit(f);
    expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code }));
}
describe("recorded comparable recommendation policy", () => {
    it("allows actual compatible cited loads and replaces unsafe raw prose without changing targets", () => {
        const f = fixture(), result = validateRecommendationSemantics(f.o, f.c);
        expect(result.exercises[0].targets).toEqual(f.rec.targets);
        expect(result.exercises[0].evidenceRefs).toEqual(["ev1"]);
        expect(result.optionalSuggestions).toEqual([]);
        expect(JSON.stringify(result)).not.toMatch(/thousand|ignore symptoms|untrusted|unsafe instruction/);
        expect(f.rec.reason).toContain("unsafe raw prose");
    });
    it("accepts recorded zero rather than inventing a load", () => {
        const f = fixture(); f.reading.rawWeight = 0; f.reading.samples[0].kg = 0; f.rec.targets.load = load(0, 0);
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load).toEqual(load(0, 0));
    });
    it("allows compatible self-report for non-load guidance with a clear limitation", () => {
        const f = fixture(); f.e.recent.sessions = []; f.rec.usesSelfReportedStrength = true;
        f.rec.action = "collect-data"; f.rec.evidenceRefs = []; f.rec.targets.load = null;
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].limitations.join(" ")).toContain("unverified");
    });
    it.each([
        ["no history", (f: Fixture) => { f.e.recent.sessions = []; f.rec.evidenceRefs = []; }],
        ["self-report only", (f: Fixture) => { f.e.recent.sessions = []; f.rec.evidenceRefs = []; f.rec.usesSelfReportedStrength = true; }],
        ["lifetime PR only", (f: Fixture) => { f.rec.evidenceRefs = ["ev2"]; }],
        ["feedback only", (f: Fixture) => { f.rec.evidenceRefs = ["ev3"]; }],
        ["no citation", (f: Fixture) => { f.rec.evidenceRefs = []; }],
        ["legacy basis", (f: Fixture) => { f.reading.basis = "legacy"; }],
        ["legacy unit", (f: Fixture) => { f.reading.unitAssumption = "legacy-kg"; }],
        ["missing unit", (f: Fixture) => { f.reading.loadUnit = undefined; }],
        ["mismatched unit", (f: Fixture) => { f.rec.targets.load!.unit = "lb"; }],
        ["noncomparable", (f: Fixture) => { f.reading.comparableWithinContext = false; }],
        ["catalog mismatch", (f: Fixture) => { f.occ.metadataMatchesCatalog = false; }],
        ["tracking mismatch", (f: Fixture) => { f.occ.trackingType = TrackingType.REPS; }],
        ["equipment mismatch", (f: Fixture) => { f.occ.equipment = Equipment.MACHINE; }],
        ["per-side mismatch", (f: Fixture) => { f.occ.perSide = true; }],
        ["no effort observation", (f: Fixture) => { f.reading.samples = [sample({ kg: 40 })]; }],
        ["no normalized measurement", (f: Fixture) => { f.reading.samples = [sample({ reps: 10 })]; }],
        ["no raw measurement", (f: Fixture) => { f.reading.rawWeight = undefined; }],
        ["stale", (f: Fixture) => { f.s.daysAgo = 91; }],
        ["future", (f: Fixture) => { f.s.daysAgo = -1; }],
        ["unknown date", (f: Fixture) => { f.s.daysAgo = null; }],
        ["unperformed", (f: Fixture) => { f.s.status = WorkoutStatus.CANCELLED; }],
        ["unknown occurrence", (f: Fixture) => { f.reading.occurrenceIndex = 5; }],
        ["unconfirmed machine", (f: Fixture) => { f.e.equipment = f.occ.equipment = Equipment.MACHINE; }],
        ["unconfirmed context", (f: Fixture) => { f.occ.equipmentContext = "equipment1"; }],
        ["ambiguous pair", (f: Fixture) => { f.occ.perSide = f.rec.perSide = f.option.perSide = true; f.reading.symmetricSidesAssumed = true; }],
    ] as const)("rejects %s", (_, edit) => reject(edit));
    it("accepts the inclusive stale-history cutoff and partial workouts with completed working sets", () => {
        const f = fixture(); f.s.daysAgo = 90; f.s.status = WorkoutStatus.PARTIAL;
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load).toEqual(load());
    });
    it("requires a citation to the newest compatible session even on the same day", () => {
        reject(f => { f.e.recent.sessions.unshift({ ...f.s, sets: [{ ...f.reading, evidence: "ev2" }] }); });
    });
    it("accepts a known exact machine context and rejects switching to another known machine", () => {
        const f = fixture(); f.e.equipment = f.occ.equipment = Equipment.MACHINE; f.occ.equipmentContext = "equipment1";
        f.rec.targets.equipmentContextRef = "equipment1";
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load).toEqual(load());
        f.e.lifetime.groups[0].equipmentContext = "equipment2"; f.rec.targets.equipmentContextRef = "equipment2";
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
    });
    it("uses per-dumbbell raw readings, not normalized totals, and requires exact implement count", () => {
        const f = fixture(); f.e.equipment = f.occ.equipment = Equipment.DUMBBELL; f.reading.basis = Basis.DUMBBELL;
        f.reading.implementCount = 2; f.reading.rawWeight = 20; f.reading.samples[0].kg = 40;
        f.rec.targets.load = { ...load(20, 20, Basis.DUMBBELL), implementCount: 2 };
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(20);
        f.rec.targets.load.implementCount = 1;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
        f.rec.targets.load.implementCount = 2; f.rec.targets.load.max = 40;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
    it("requires both explicit sides and honors the weaker side and paired reps", () => {
        const f = fixture(); f.rec.perSide = f.occ.perSide = f.option.perSide = true;
        f.reading.rawWeight = undefined; f.reading.rawLeftWeight = 35; f.reading.rawRightWeight = 40;
        f.reading.samples = [sample({ side: "left", kg: 35, reps: 8 }), sample({ side: "right", kg: 40, reps: 10 })];
        f.rec.targets.load = load(35, 35); f.rec.targets.reps = { min: 8, max: 8 };
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(35);
        f.rec.targets.reps.max = 9;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
        f.rec.targets.reps.max = 8; f.reading.samples.pop();
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
    });
    it("handles added bodyweight and physical assistance as distinct load bases", () => {
        const f = fixture(); f.e.equipment = f.occ.equipment = Equipment.BODYWEIGHT; f.e.exerciseType = ExerciseType.CALISTHENICS;
        f.reading.basis = Basis.ADDED; f.reading.additionalWeightKg = 5;
        f.rec.targets.load = load(5, 5, Basis.ADDED);
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(5);
        f.occ.equipmentContext = "equipment1"; f.rec.targets.equipmentContextRef = "equipment1";
        f.reading.basis = Basis.ASSISTANCE; f.reading.samples = [sample({ assistanceKg: 20, reps: 10 })];
        f.rec.targets.load = load(20, 20, Basis.ASSISTANCE);
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(20);
        f.rec.targets.load = load(10, 10, Basis.ASSISTANCE);
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
    it("requires explicit plate-loaded equipment configuration for non-unilateral per-side readings", () => {
        const f = fixture(); f.reading.basis = Basis.SIDE; f.rec.targets.load = load(40, 40, Basis.SIDE);
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
        f.occ.equipmentContext = "equipment1"; f.rec.targets.equipmentContextRef = "equipment1"; f.reading.equipmentWeight = 20;
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(40);
    });
    it("requires device context and exact observed assistance level for machine assistance", () => {
        const f = fixture(); f.e.equipment = f.occ.equipment = Equipment.BODYWEIGHT; f.e.exerciseType = ExerciseType.CALISTHENICS;
        f.reading.basis = Basis.ASSISTANCE; f.reading.assistanceLevel = 3;
        f.rec.targets.load = null; f.rec.targets.assistanceLevel = { min: 3, max: 3 };
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
        f.occ.equipmentContext = "equipment1"; f.rec.targets.equipmentContextRef = "equipment1";
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.assistanceLevel).toEqual({ min: 3, max: 3 });
        f.rec.targets.assistanceLevel.max = 4;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
    it("requires timed load evidence to contain completed duration and bounds joint duration", () => {
        const f = fixture(); f.e.trackingType = f.occ.trackingType = f.rec.trackingType = TrackingType.WEIGHT_DURATION;
        f.rec.targets.reps = null; f.rec.targets.durationSeconds = { min: 10, max: 20 };
        f.reading.samples = [sample({ kg: 40, seconds: 30 })];
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.durationSeconds?.max).toBe(20);
        f.reading.samples[0].seconds = undefined;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
    });
    it("does not let a band or equipment reference bypass the numerical evidence gate", () => {
        reject(f => { f.rec.targets.load = null; f.occ.equipmentContext = "equipment1"; f.rec.targets.equipmentContextRef = "equipment1"; });
    });
    it("keeps equipment-specific band resistance at an exact recorded level", () => {
        const f = fixture(); f.e.equipment = f.occ.equipment = Equipment.RESISTANCE_BAND;
        f.e.trackingType = f.occ.trackingType = f.rec.trackingType = TrackingType.RESISTANCE_REPS;
        f.reading.band = "band1"; f.reading.resistance = 3;
        f.rec.targets.load = null; f.rec.targets.bandRef = "band1"; f.rec.targets.resistance = { min: 3, max: 3 };
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.resistance).toEqual({ min: 3, max: 3 });
        f.rec.targets.resistance.max = 4;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
    it.each([
        ["above recorded", (f: Fixture) => { f.rec.targets.load!.max = 41; }],
        ["increase action without load", (f: Fixture) => { f.rec.action = "increase-load"; f.rec.targets.load = null; }],
        ["pretend maintain", (f: Fixture) => { f.rec.targets.load = load(30, 30); }],
        ["pretend reduce", (f: Fixture) => { f.rec.action = "reduce-load"; }],
        ["collect with load", (f: Fixture) => { f.rec.action = "collect-data"; }],
        ["paired rep overrun", (f: Fixture) => { f.rec.targets.reps!.max = 11; }],
        ["excess sets", (f: Fixture) => { f.rec.targets.sets = 4; }],
        ["excess rest", (f: Fixture) => { f.rec.targets.restSeconds = 3601; }],
        ["no metric for action", (f: Fixture) => { f.rec.action = "adjust-rest"; f.rec.targets.restSeconds = null; }],
        ["discomfort", (f: Fixture) => { f.c.providerContext.feedback.recent[0].discomfort = [{ exerciseRef: "exercise1", severity: 1 }]; }],
        ["unjustified reps", (f: Fixture) => { f.rec.targets.load = null; f.rec.targets.reps!.max = 99999; }],
        ["false increase reps", (f: Fixture) => { f.rec.targets.load = null; f.rec.action = "increase-reps"; }],
    ] as const)("rejects %s with otherwise valid structured output", (_, edit) => reject(edit, "UNSAFE_TARGET"));
    it("accepts reduce-load and no-target deferral for discomfort", () => {
        const f = fixture(); f.rec.action = "reduce-load"; f.rec.targets.load = load(30, 35);
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(35);
        f.rec.action = "no-target"; f.rec.targets = targets(); f.c.providerContext.feedback.recent[0].discomfort = [{ exerciseRef: "exercise1", severity: 1 }];
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].reason).toContain("discomfort");
    });
});

function progressionFixture() {
    const f = fixture();
    const declared: NonNullable<Fixture["option"]["loadProgression"]> = { source: "owner-declared-equipment" as const, equipmentContextRef: "equipment1", unit: "kg" as const,
        basis: Basis.TOTAL, increment: 2.5, maxLoad: 60, implementCount: null };
    f.option.loadProgression = declared;
    f.rec.action = "increase-load";
    f.rec.targets.load = load(42.5, 42.5);
    f.rec.targets.equipmentContextRef = "equipment1";
    f.occ.equipmentContext = "equipment1";
    f.rec.evidenceRefs = ["progress0-0", "progress1-0", "progress2-0"];
    f.e.recent.sessions = [2, 6, 10].map((daysAgo, day) => ({
        ...f.s, daysAgo, omittedWorkingSets: 0,
        occurrences: [{ ...f.occ }],
        sets: Array.from({ length: 3 }, (_, i) => {
            const evidence = "progress" + day + "-" + i;
            f.c.localOnly.evidence[evidence] = { sessionId: "session" + day, revision: 1 };
            return { ...f.reading, evidence, samples: [sample({ kg: 40, reps: 12 })], rpe: 7, rir: 3, restSeconds: 90 };
        }),
    }));
    return { ...f, declared, days: f.e.recent.sessions };
}
type Progress = ReturnType<typeof progressionFixture>;
function rejectProgress(edit: (f: Progress) => void, code: string) {
    const f = progressionFixture(); edit(f);
    expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code }));
}
describe("owner-declared incremental progression gate", () => {
    it("accepts a model-selected single known step from three complete comparable days without changing the output", () => {
        const f = progressionFixture();
        const result = validateRecommendationSemantics(f.o, f.c);
        expect(result.exercises[0].targets.load).toEqual(f.rec.targets.load);
        expect(result.exercises[0].reason).toContain("declared equipment increment");
        expect(result.exercises[0].limitations.join(" ")).toContain("Confirm");
        expect(result.exercises[0].evidenceRefs).toEqual(f.rec.evidenceRefs);
    });
    it("allows valid RPE-only or RIR-only observed effort without inventing the other", () => {
        const f = progressionFixture();
        f.days[0].sets.forEach(s => s.rpe = null);
        f.days[1].sets.forEach(s => s.rir = null);
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].action).toBe("increase-load");
    });
    it("accepts exact per-dumbbell increments in the recorded raw unit, not normalized total", () => {
        const f = progressionFixture(); f.e.equipment = Equipment.DUMBBELL;
        f.declared.basis = Basis.DUMBBELL; f.option.loadProgression = { ...f.declared, implementCount: 2, increment: 2 };
        f.rec.targets.load = { ...load(42, 42, Basis.DUMBBELL), implementCount: 2 };
        for (const d of f.days) {
            d.occurrences[0].equipment = Equipment.DUMBBELL;
            for (const s of d.sets) { s.basis = Basis.DUMBBELL; s.implementCount = 2; s.samples[0].kg = 80; }
        }
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].targets.load?.max).toBe(42);
    });
    it("accepts timed evidence with explicit plan duration and no increased effort", () => {
        const f = progressionFixture(); f.e.trackingType = f.rec.trackingType = TrackingType.WEIGHT_DURATION;
        f.option.maxDurationSeconds = 30; f.option.minDurationSeconds = 20;
        f.rec.targets.reps = null; f.rec.targets.durationSeconds = { min: 20, max: 30 };
        for (const d of f.days) {
            d.occurrences[0].trackingType = TrackingType.WEIGHT_DURATION;
            d.sets.forEach(s => s.samples = [sample({ kg: 40, seconds: 30 })]);
        }
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].action).toBe("increase-load");
    });
    it("accepts explicitly equal bilateral readings and rejects a hidden weaker side", () => {
        const f = progressionFixture(); f.rec.perSide = f.option.perSide = true;
        for (const d of f.days) {
            d.occurrences[0].perSide = true;
            d.sets.forEach(s => {
                s.rawLeftWeight = s.rawRightWeight = 40;
                s.samples = [sample({ side: "left", kg: 40, reps: 12 }), sample({ side: "right", kg: 40, reps: 12 })];
            });
        }
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].action).toBe("increase-load");
        f.days[1].sets[2].rawLeftWeight = 35;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
    });
    it("accepts stable plate loading but not a changed bar weight", () => {
        const f = progressionFixture();
        f.declared.basis = Basis.SIDE; f.rec.targets.load!.basis = Basis.SIDE;
        for (const d of f.days) d.sets.forEach(s => { s.basis = Basis.SIDE; s.equipmentWeight = 20; });
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].action).toBe("increase-load");
        f.days[1].sets[2].equipmentWeight = 15;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
    });
    it("accepts explicit added bodyweight in kg, but never treats assistance as an increase", () => {
        const f = progressionFixture();
        f.e.equipment = Equipment.BODYWEIGHT; f.e.exerciseType = ExerciseType.CALISTHENICS;
        f.declared.basis = Basis.ADDED; f.rec.targets.load!.basis = Basis.ADDED;
        for (const d of f.days) { d.occurrences[0].equipment = Equipment.BODYWEIGHT;
            d.sets.forEach(s => { s.basis = Basis.ADDED; s.additionalWeightKg = 40; }); }
        expect(validateRecommendationSemantics(f.o, f.c).exercises[0].action).toBe("increase-load");
        f.rec.targets.durationSeconds = { min: 10, max: 10 };
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
        f.rec.targets.durationSeconds = null; f.rec.targets.load!.basis = Basis.ASSISTANCE;
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
    it.each([
        ["no declaration", (f: Progress) => { f.option.loadProgression = null; }],
        ["wrong basis", (f: Progress) => { f.declared.basis = Basis.SIDE; }],
        ["wrong unit", (f: Progress) => { f.declared.unit = "lb"; }],
        ["wrong device", (f: Progress) => { f.declared.equipmentContextRef = "equipment2"; }],
        ["invalid count", (f: Progress) => { f.option.loadProgression = { ...f.declared, implementCount: 1 }; }],
        ["unknown or zero increment", (f: Progress) => { f.declared.increment = 0; }],
        ["two sessions", (f: Progress) => { f.days.pop(); f.rec.evidenceRefs.pop(); }],
        ["same day twice", (f: Progress) => { f.days[1].daysAgo = f.days[0].daysAgo; }],
        ["stale", (f: Progress) => { f.days[0].daysAgo = 15; f.days[1].daysAgo = 18; f.days[2].daysAgo = 24; }],
        ["gap", (f: Progress) => { f.days[2].daysAgo = 25; }],
        ["outside window", (f: Progress) => { f.days[2].daysAgo = 31; }],
        ["unknown session date", (f: Progress) => { f.days[1].daysAgo = null; }],
        ["partial", (f: Progress) => { f.days[1].status = WorkoutStatus.PARTIAL; }],
        ["omitted sets", (f: Progress) => { f.days[1].omittedWorkingSets = 1; }],
        ["uncited day", (f: Progress) => { f.rec.evidenceRefs.pop(); }],
        ["different baseline", (f: Progress) => { f.days[1].sets[2].rawWeight = 30; }],
        ["legacy unit", (f: Progress) => { f.days[1].sets[2].unitAssumption = "legacy-kg"; }],
        ["zero baseline", (f: Progress) => { f.days[0].sets[0].rawWeight = 0; }],
        ["ambiguous occurrence", (f: Progress) => { f.days[1].occurrences.push({ ...f.days[1].occurrences[0], index: 1 }); }],
        ["wrong tracking metadata", (f: Progress) => { f.days[1].occurrences[0].trackingType = TrackingType.REPS; }],
        ["unknown equipment", (f: Progress) => { f.days[1].occurrences[0].equipmentContext = null; }],
        ["too few performed sets", (f: Progress) => { f.days[1].sets.pop(); }],
    ] as const)("rejects progression with %s", (_, edit) => rejectProgress(edit, "INSUFFICIENT_EVIDENCE"));
    it.each([
        ["multi-step", (f: Progress) => { f.rec.targets.load = load(45, 45); }],
        ["fractional invented step", (f: Progress) => { f.rec.targets.load = load(41, 41); }],
        ["range with unavailable midpoint", (f: Progress) => { f.rec.targets.load = load(40, 42.5); }],
        ["relative ceiling", (f: Progress) => { f.declared.increment = 5; f.rec.targets.load = load(45, 45); }],
        ["availability ceiling", (f: Progress) => { f.declared.maxLoad = 41; }],
        ["not an increase", (f: Progress) => { f.rec.targets.load = load(40, 40); }],
        ["hard final set", (f: Progress) => { f.days[1].sets[2].rpe = 9; }],
        ["low reserve", (f: Progress) => { f.days[1].sets[2].rir = 1; }],
        ["invalid RPE", (f: Progress) => { f.days[1].sets[2].rpe = -1; }],
        ["invalid RIR", (f: Progress) => { f.days[1].sets[2].rir = -1; }],
        ["unknown effort", (f: Progress) => { f.days[1].sets[2].rpe = f.days[1].sets[2].rir = null; }],
        ["missed top reps", (f: Progress) => { f.days[1].sets[2].samples[0].reps = 10; }],
        ["increased reps", (f: Progress) => { f.rec.targets.reps!.max = 13; }],
        ["missing explicit reps", (f: Progress) => { f.rec.targets.reps = null; }],
        ["extra sets", (f: Progress) => { f.rec.targets.sets = 4; }],
        ["shorter rest", (f: Progress) => { f.rec.targets.restSeconds = 60; }],
        ["shorter than actual rest", (f: Progress) => { f.days[2].sets[2].restSeconds = 120; }],
        ["historical high fatigue", (f: Progress) => { f.c.providerContext.feedback.recent[0].fatigue = 4; }],
        ["historical low energy", (f: Progress) => { f.c.providerContext.feedback.recent[0].energy = 2; }],
        ["discomfort", (f: Progress) => { f.c.providerContext.feedback.recent[0].discomfort = [{ exerciseRef: "exercise1", severity: 1 }]; }],
        ["other action bypass", (f: Progress) => { f.rec.action = "adjust"; }],
    ] as const)("rejects progression with %s", (_, edit) => rejectProgress(edit, "UNSAFE_TARGET"));
});
function cardioFixture() {
    const f = fixture(); f.c.providerContext.upcomingWorkout.slots = []; f.o.exercises = [];
    f.c.providerContext.upcomingWorkout.cardio = [{ cardioIndex: 0, type: CardioType.WALKING, durationMinutes: 15,
        speedKmh: 4, inclinePercent: 2, resistance: 10 }] as Prepared["providerContext"]["upcomingWorkout"]["cardio"];
    f.o.cardio = [{ ...advice(), cardioIndex: 0, type: CardioType.WALKING, evidenceRefs: [], targets: { ...endurance(), durationSeconds: { min: 600, max: 900 }, speedKmh: { min: 3, max: 4 }, paceSecondsPerKm: { min: 900, max: 900 } } }];
    return { ...f, t: f.o.cardio[0].targets };
}
describe("non-load endurance bounds", () => {
    it("allows existing planned non-load guidance and refuses device-specific resistance", () => {
        const f = cardioFixture(); expect(validateRecommendationSemantics(f.o, f.c).cardio[0].targets).toEqual(f.t);
        f.t.resistance = { min: 10, max: 10 };
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "INSUFFICIENT_EVIDENCE" }));
    });
    it("uses cited actual non-load endurance observations and rejects incompatible distance/time/speed combinations", () => {
        const f = cardioFixture();
        f.c.providerContext.endurance = [{ type: CardioType.WALKING, recent: [{ evidence: "ev1", daysAgo: 2, seconds: 900, distanceKm: 1, speedKmh: 4, inclinePercent: 2 }], records: {} }] as Prepared["providerContext"]["endurance"];
        f.o.cardio[0].evidenceRefs = ["ev1"]; f.t.distanceKm = { min: 0.8, max: 1 };
        expect(validateRecommendationSemantics(f.o, f.c).cardio[0].targets.distanceKm?.max).toBe(1);
        f.t.durationSeconds = { min: 10, max: 15 };
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
    it("rejects an endurance adjustment without an endurance target", () => {
        reject(f => { f.rec.action = "adjust-endurance"; }, "UNSAFE_TARGET");
    });
    it.each([
        (f: ReturnType<typeof cardioFixture>) => { f.t.speedKmh!.max = 100; },
        (f: ReturnType<typeof cardioFixture>) => { f.t.durationSeconds!.max = 99999; },
        (f: ReturnType<typeof cardioFixture>) => { f.t.paceSecondsPerKm = { min: 1, max: 1 }; },
        (f: ReturnType<typeof cardioFixture>) => { f.t.paceSecondsPerKm = { min: 99999, max: 99999 }; },
        (f: ReturnType<typeof cardioFixture>) => { f.t.speedKmh = { min: 1, max: 2 }; },
        (f: ReturnType<typeof cardioFixture>) => { f.t.distanceKm = { min: 2, max: 2 }; },
    ])("rejects unsupported or contradictory endurance metric (%#)", edit => {
        const f = cardioFixture(); edit(f);
        expect(() => validateRecommendationSemantics(f.o, f.c)).toThrow(expect.objectContaining({ code: "UNSAFE_TARGET" }));
    });
});

describe("fixed prompt and semantic result boundary", () => {
    const consent = { owner: "owner", revision: 1, disclosureVersion: "fixture" } as AIConsentSnapshot;
    const result = (output: unknown) => ({ provider: "groq", model: GROQ_MODEL, output, usage: { inputTokens: 100, outputTokens: 200, totalTokens: 300 }, requestBudget: buildBudgetedGroqRequest({ ...workoutRecommendationRequest(), context: "{}" }).requestBudget, latencyMs: 10 });
    it("uses the versioned prompt, exact schema and no caller-defined context or instructions", async () => {
        const f = fixture(); vi.mocked(generateConsentedStructured).mockResolvedValueOnce(result(f.o));
        const r = await generateValidatedWorkoutRecommendation("owner", consent, f.c);
        expect(generateConsentedStructured).toHaveBeenLastCalledWith("owner", consent, f.c);
        expect(workoutRecommendationRequest()).toEqual({
            systemPrompt: RECOMMENDATION_SYSTEM_PROMPT, schemaName: RECOMMENDATION_SCHEMA_NAME, schema: RECOMMENDATION_SCHEMA,
            maxCompletionTokens: AI_REQUEST_BUDGET.maxCompletionTokens,
        });
        expect(r.requestBudget).toEqual(result(f.o).requestBudget);
        expect(r.promptVersion).toBe(RECOMMENDATION_PROMPT_VERSION);
        expect(r.recommendation.exercises[0].targets).toEqual(f.rec.targets);
        expect(r).not.toHaveProperty("output");
        expect(workoutRecommendationRequest()).not.toHaveProperty("context");
    });
    it("fails closed for unsafe model output and does not retry", async () => {
        vi.mocked(generateConsentedStructured).mockClear();
        const f = fixture(); f.e.recent.sessions = []; f.rec.evidenceRefs = [];
        vi.mocked(generateConsentedStructured).mockResolvedValueOnce(result(f.o));
        await expect(generateValidatedWorkoutRecommendation("owner", consent, f.c)).rejects.toMatchObject({ code: "INSUFFICIENT_EVIDENCE" });
        expect(generateConsentedStructured).toHaveBeenCalledTimes(1);
    });
});
