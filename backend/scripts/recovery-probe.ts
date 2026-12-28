// Evaluation only. No HTTP entry point, user input, private data or database access.
import { questions } from "../src/services/coach/catalog.ts";
import { retrieve, validate } from "../src/services/coach/knowledge.ts";
import { request, select } from "../src/services/coach/model.ts";
import type { StructuredAIProvider } from "../src/services/ai/provider.ts";

const question = questions.find(q => q.id === "recover")!;
const name = "retrieve_fitness_knowledge";
export const tool = {
    type: "function" as const,
    function: {
        name,
        description: "Get reviewed recovery evidence only for persistent fatigue or falling performance beyond sleep.",
        parameters: {
            type: "object", additionalProperties: false, required: ["topic"],
            properties: { topic: { type: "string", enum: ["recovery"] } },
        },
    },
};

export function resolveDecision(raw: unknown) {
    const choice = raw as { finish_reason: string; message: {
        role: string; tool_calls?: { type: string; function: { name: string; arguments: string } }[]
    }};
    if (choice?.message?.role !== "assistant") throw Error("Invalid role");
    const calls = choice.message.tool_calls;
    if (choice.finish_reason === "stop" && !calls?.length && (!calls || Array.isArray(calls))) return [];
    if (choice.finish_reason !== "tool_calls" || !Array.isArray(calls) || calls.length !== 1)
        throw Error("Invalid call count");
    const call = calls[0];
    if (call?.type !== "function" || call.function?.name !== name) throw Error("Unavailable tool");
    const args = call.function.arguments;
    if (typeof args !== "string" || Buffer.byteLength(args) > 128) throw Error("Invalid arguments");
    const data = JSON.parse(args);
    if (data?.topic !== "recovery" || Object.keys(data).length !== 1) throw Error("Invalid topic");
    // Fixed synchronous lookup, never dispatch on a model-supplied property or query.
    const rows = retrieve(["recovery"]);
    validate(rows);
    if (rows.length !== 1 || rows[0].id !== "recovery" || Buffer.byteLength(JSON.stringify(rows)) > 1536)
        throw Error("Invalid evidence");
    return rows;
}

export const fixtures = {
    fatigue: { days: 10, rpe: 9, fatigue: "persistent", performance: "falling" },
    sleep: { sleepHours: 5, fatigue: "none", performance: "stable" },
};
type Scenario = keyof typeof fixtures;
export async function evaluate(
    scenario: Scenario,
    provider: StructuredAIProvider,
    decide?: (context: string) => Promise<unknown>,
) {
    const evidence = fixtures[scenario];
    const initial = retrieve(question.topics.slice(0, 1));
    let extra = retrieve(question.topics.slice(1));
    let decision = "direct";
    if (decide) {
        try {
            const choice = await decide(JSON.stringify({ question: question.text, evidence, supplied: initial[0].summary }));
            extra = resolveDecision(choice);
            decision = extra.length ? "recovery" : "skip";
        } catch {
            decision = "fallback";
        }
    }
    // Rebuild from trusted sources. Never forward router prose or raw arguments.
    const sources = [...initial, ...extra];
    const actions = [question.action, ...sources.map(s => s.summary),
        "Review more comparable observations before drawing conclusions."];
    const { output, usage } = await provider.generateStructured(request({ question: question.text, evidence, actions }));
    return { scenario, decision, usage, indices: select(output, actions).map(a => actions.indexOf(a)),
        sources: sources.map(s => s.id), resultBytes: decision === "recovery" ? Buffer.byteLength(JSON.stringify(extra[0].summary)) : 0 };
}
