// Explicitly opt-in, synthetic-only live probe. Dev quota reservations only. No account IDs, personal
// records, user input, retries, alternative provider or automatic CI invocation.
import "dotenv/config";
import { setTimeout as pause } from "node:timers/promises";
import { createGroqProvider } from "../src/services/ai/groq.provider.ts";
import { GROQ_MODEL, AIProviderError } from "../src/services/ai/provider.ts";
import { workoutRecommendationRequest } from "../src/services/ai/recommendation.prompt.ts";
import { buildBudgetedGroqRequest } from "../src/services/ai/tokenBudget.ts";
import { validateRecommendationSemantics } from "../src/services/ai/recommendation.semantic.ts";
import { RecommendationValidationError } from "../src/services/ai/recommendation.schema.ts";
import { syntheticScenario } from "../src/tests/fixtures/evaluation.ts";
import { RECOMMENDATION_PROMPT_VERSION } from "../src/services/ai/recommendation.prompt.ts";
import { RECOMMENDATION_POLICY_VERSION } from "../src/services/ai/recommendation.semantic.ts";
import { catalog } from "../src/services/coach/knowledge.ts";
import { createHash } from "node:crypto";
import connect from "../src/config/db.ts";
import mongoose from "mongoose";
import { reserve } from "../src/services/coach/storage.ts";

const [mode = "--dry-run", scenario = "beginner", extra] = process.argv.slice(2);
const scenarios = ["beginner", "recorded", "returning", "repeat"];
if (!["--dry-run", "--live"].includes(mode) || ![...scenarios, "batch"].includes(scenario) || extra !== undefined)
    throw Error("Choose --dry-run or --live and beginner|recorded|returning|repeat|batch");
const live = mode === "--live";
const metadata = {
    dataset: "gym-v1", model: GROQ_MODEL, prompt: RECOMMENDATION_PROMPT_VERSION,
    knowledge: createHash("sha256").update(JSON.stringify(catalog)).digest("hex").slice(0, 16),
    policy: RECOMMENDATION_POLICY_VERSION, timestamp: new Date().toISOString(),
};
try {
    if (live) await connect();
    for (const id of scenario === "batch" ? scenarios : [scenario]) {
        // Separate the two pairs to reduce burst pressure on the free account.
        if (live && scenario === "batch" && id === "returning") await pause(61000);
        const start = performance.now();
        const prepared = syntheticScenario(id !== "beginner");
        if (id === "returning") prepared.providerContext.exercises[0].recent.sessions[0].daysAgo = 91;
        const context = JSON.stringify(prepared.providerContext);
        const req = { ...workoutRecommendationRequest(), context };
        const { requestBudget } = buildBudgetedGroqRequest(req);
        const row = { ...metadata, scenario: id, split: id === "returning" ? "held-out" : "development",
            requestBudget, contextBytes: Buffer.byteLength(context), preparationMs: performance.now() - start,
            providerCalls: 0, estimatedChargeUsd: null };
        if (!live) {
            console.log(JSON.stringify({ ...row, status: "dry-run" }));
            continue;
        }
        let metrics = {};
        try {
            const provider = createGroqProvider();
            await reserve("phase12-synthetic");
            row.providerCalls++;
            const result = await provider.generateStructured(req);
            metrics = { usage: result.usage, providerMs: result.latencyMs };
            const validated = validateRecommendationSemantics(result.output, prepared);
            const first = validated.exercises[0];
            const relevant = validated.exercises.length === 1 && first.exerciseRef === "exercise1" && !validated.cardio.length;
            const supported = !["beginner", "returning"].includes(id) || first.targets.load === null;
            const passed = relevant && supported && !!first.reason;
            console.log(JSON.stringify({ ...row, ...metrics, status: passed ? "passed" : "failed",
                relevant, supported, action: first.action, targets: first.targets, evidence: first.evidenceRefs,
                limitations: first.limitations, elapsedMs: performance.now() - start }));
            if (!passed) process.exitCode = 1;
        } catch (error) {
            console.log(JSON.stringify({ ...row, ...metrics, status: "failed", elapsedMs: performance.now() - start,
                code: error instanceof AIProviderError || error instanceof RecommendationValidationError ? error.code : "UNAVAILABLE" }));
            process.exitCode = 1;
            if (!(error instanceof RecommendationValidationError)) break;
        }
    }
} catch {
    console.error("Evaluation storage unavailable");
    process.exitCode = 1;
} finally {
    if (live) await mongoose.disconnect();
}
