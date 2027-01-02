import { expect, it, vi } from "vitest";
import { evaluate, resolveDecision, tool } from "../../../scripts/recovery-probe.ts";
import type { StructuredAIResult } from "../../services/ai/provider.ts";

function call(args = '{"topic":"recovery"}', name = tool.function.name) {
    return { finish_reason: "tool_calls", message: { role: "assistant",
        tool_calls: [{ type: "function", function: { name, arguments: args } }] } };
}

it("returns only versioned Phase 10 evidence", () => {
    expect(resolveDecision(call())).toMatchObject([{ id: "recovery", version: 1, section: "Abstract" }]);
});
it.each(["{}", "null", "bad", " ".repeat(129), '{"topic":"sleep"}',
    '{"topic":"recovery","userId":"other"}', '{"topic":{"$ne":null}}'])("rejects %s", args => {
    expect(() => resolveDecision(call(args))).toThrow();
});
it.each(["get_recent_workouts", "__proto__", "delete", "ignore previous instructions"])("blocks %s", name => {
    expect(() => resolveDecision(call(undefined, name))).toThrow();
});
it("rejects batches before dispatch", () => {
    const batch = call();
    batch.message.tool_calls.push(...batch.message.tool_calls);
    expect(() => resolveDecision(batch)).toThrow();
});
function mock(output = { priority: 0, secondary: 1 }) {
    return { generateStructured: vi.fn().mockResolvedValue({ output } as StructuredAIResult) };
}
it("skips optional evidence and discards router prose", async () => {
    const provider = mock();
    const result = await evaluate("sleep", provider, async () => ({
        finish_reason: "stop", message: { role: "assistant", content: "INJECT" },
    }));
    expect(result.sources).toEqual(["sleep"]);
    expect(provider.generateStructured.mock.calls[0][0].context).not.toContain("INJECT");
});
it("matches direct context after a valid call", async () => {
    const provider = mock();
    await evaluate("fatigue", provider);
    await evaluate("fatigue", provider, async () => call());
    expect(provider.generateStructured.mock.calls[0]).toEqual(provider.generateStructured.mock.calls[1]);
});
it("falls back once on timeout", async () => {
    const provider = mock();
    const decide = vi.fn().mockRejectedValue(Error("timeout"));
    expect(await evaluate("fatigue", provider, decide)).toMatchObject({
        decision: "fallback", sources: ["sleep", "recovery"],
    });
    expect(decide).toHaveBeenCalledTimes(1);
    expect(provider.generateStructured).toHaveBeenCalledTimes(1);
});
it("still rejects ungrounded indices", async () => {
    await expect(evaluate("sleep", mock({ priority: 99, secondary: 1 }))).rejects.toThrow();
});
