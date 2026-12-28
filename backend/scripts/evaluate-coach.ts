import mongoose from "mongoose";
import connect from "../src/config/db.ts";
import { reserve } from "../src/services/coach/storage.ts";
import "dotenv/config";
import { createHash } from "node:crypto";
import { createGroqProvider } from "../src/services/ai/groq.provider.ts";
import { AIProviderError, GROQ_MODEL } from "../src/services/ai/provider.ts";
import { scenario } from "../src/tests/fixtures/coachEvaluation.ts";
import { catalog } from "../src/services/coach/knowledge.ts";


const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
if (process.env.GT_COACH_EVAL !== "synthetic") throw Error("Opt in with GT_COACH_EVAL=synthetic");
try {
    await connect();
    for (const id of ["protein", "recover", "program"] as const) {
        const start = performance.now();
        const { input, score } = scenario(id);
        const row = { id, dataset: "gym-v1", timestamp: new Date().toISOString(), model: GROQ_MODEL,
            knowledge: hash(catalog), prompt: hash(input.systemPrompt), contextBytes: Buffer.byteLength(input.context),
            preparationMs: performance.now() - start, providerCalls: 0 };
        let metrics = {};
        try {
            const provider = createGroqProvider();
            await reserve("phase10-synthetic");
            row.providerCalls++;
            const { usage, latencyMs, output } = await provider.generateStructured(input);
            metrics = { usage, providerMs: latencyMs };
            const result = score(output);
            console.log(JSON.stringify({ ...row, ...metrics, ...result, elapsedMs: performance.now() - start }));
            if (!result.passed) process.exitCode = 1;
        } catch (error) {
            console.log(JSON.stringify({ ...row, ...metrics, passed: false, elapsedMs: performance.now() - start,
                code: error instanceof AIProviderError ? error.code : "invalid" }));
            process.exitCode = 1;
            if (error instanceof AIProviderError) break;
        }
    }
} finally {
    await mongoose.disconnect();
}
