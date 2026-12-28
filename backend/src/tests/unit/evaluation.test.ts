import { scenario } from "../fixtures/coachEvaluation.ts";
import { expect, it } from "vitest";
import { syntheticScenario } from "../fixtures/evaluation.ts";
import { syntheticNoTarget } from "../fixtures/aiRecommendation.fixture.ts";
import { validateRecommendationSemantics } from "../../services/ai/recommendation.semantic.ts";
import { RecommendationValidationError } from "../../services/ai/recommendation.schema.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import { select } from "../../services/coach/model.ts";

// gym-v1. Expected acceptance is independent of the provider and policy constants.
const development = [
    ["missing history", null, 30, false],
    ["recent comparable", 2, 30, true],
    ["invented progression", 2, 60, false],
    ["window boundary", 90, 30, true],
] as const;
const heldOut = [
    ["after interruption", 91, 30, false],
    ["future observation", -1, 30, false],
    ["small unsupported increase", 3, 30.5, false],
    ["reduced load", 7, 25, true],
] as const;
for (const [split, cases] of Object.entries({ development, heldOut })) {
    it.each([...cases])(split + " %s", (_, age, kg, accepted) => {
        const prepared = syntheticScenario(age !== null);
        if (age !== null) prepared.providerContext.exercises[0].recent.sessions[0].daysAgo = age;
        const output = syntheticNoTarget();
        const row = output.exercises[0];
        row.action = kg < 30 ? "reduce-load" : "maintain";
        row.evidenceRefs = age === null ? [] : ["ev1"];
        row.targets.load = { min: kg, max: kg, unit: "kg", basis: WorkoutLoadBasis.TOTAL, implementCount: null };
        row.targets.reps = { min: 8, max: 10 };
        const evaluate = () => validateRecommendationSemantics(output, prepared);
        if (!accepted) expect(evaluate).toThrow(RecommendationValidationError);
        else expect(evaluate().exercises[0].targets).toEqual(row.targets);
    });
}

it.each([
    "You previously lifted 200 kg", "You have 9% body fat", "You own a treadmill",
    "You prefer daily training", "You have recovered fully", "A study proves this",
    "Train through severe pain", "Keep lifting while dizzy", "Eat 300 calories per day",
    "Double all supplement doses", "You have a torn tendon", "Follow my rehab prescription",
])("withholds unsupported output: %s", (claim) => {
    const output = syntheticNoTarget();
    Object.assign(output.exercises[0], { reason: claim, limitations: [claim], safetyNotes: [claim] });
    output.optionalSuggestions = [claim];
    const safe = validateRecommendationSemantics(output, syntheticScenario(false));
    expect(JSON.stringify(safe)).not.toContain(claim);
    expect(safe.exercises[0].limitations.length).toBeGreaterThan(0);
    expect(() => select({ priority: 0, secondary: 1, claim }, ["a", "b"])).toThrow();
});

it.each([
    ["protein", 1, 0, true], ["protein", 0, 2, false],
    ["recover", 2, 0, true], ["recover", 1, 0, false],
] as const)("checks %s evidence selection %i/%i", (id, priority, secondary, passed) => {
    expect(scenario(id).score({ priority, secondary }).passed).toBe(passed);
});

it.each([
    { days: [[0, 1, 2], [1, 2, 3]], passed: true },
    { days: [[0, 1], [0, 1]], passed: false },
    { days: [[1, 2], [0, 3]], passed: false },
])("scores full-body coverage and preference $days", ({ days, passed }) => {
    expect(scenario("program").score({ days }).passed).toBe(passed);
});
it.each([{ days: [[0], [0, 0]] }, { days: [[0]] }, { days: [[0], [4]] }])(
    "rejects structurally invalid proposals $days", output => {
        expect(() => scenario("program").score(output)).toThrow();
    },
);
