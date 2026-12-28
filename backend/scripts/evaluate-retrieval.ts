import { questions, retrieve } from "../src/services/coach/catalog.ts";
import { catalog, ground, planTopics, type Topic } from "../src/services/coach/knowledge.ts";
import { request } from "../src/services/coach/model.ts";

// Frozen Phase 09 topics, then review targets. Keep these independent of runtime routing.
const cases: [string, Topic[], Topic[]][] = [
    ["plateau", ["lifting", "recovery"], ["lifting", "recovery"]],
    ["growth", ["lifting", "nutrition"], ["dose", "nutrition"]],
    ["loss", ["composition", "activity"], ["composition", "activity"]],
    ["trends", [], ["composition", "waist"]],
    ["balance", ["lifting", "recovery"], ["overlap", "lifting"]],
    ["neglect", ["lifting"], ["overlap", "lifting"]],
    ["frequency", ["lifting"], ["dose", "lifting"]],
    ["program:upper-lower", ["activity", "lifting"], ["split", "lifting"]],
    ["recover", ["sleep", "recovery"], ["sleep", "recovery"]],
    ["deload", ["recovery"], ["deload", "recovery"]],
    ["protein", ["nutrition"], ["nutrition"]],
    ["fuel", [], ["diet", "fuel"]],
    ["cardio", ["activity", "lifting"], ["activity", "concurrent"]],
    ["program:calisthenics", ["activity", "lifting"], ["bodyweight", "lifting"]],
    ["return", ["activity", "lifting"], ["activity", "safety"]],
    ["effort", [], ["effort"]],
    ["safe", [], ["safety", "activity"]],
    ["diagnose", [], []],
    ["fat", [], []],
];
function mapped(id: string) {
    return id.startsWith("program:")
        ? planTopics(id.split(":")[1])
        : (questions.find((q) => q.id === id)?.topics ?? []);
}
function keywords(id: string): Topic[] {
    const words = new Set((questions.find((q) => q.id === id)?.text ?? id).toLowerCase().match(/[a-z]{4,}/g));
    return catalog
        .map((s) => ({ id: s.id, hits: s.subtopics.filter((t) => words.has(t.toLowerCase())).length }))
        .filter((s) => s.hits)
        .sort((a, b) => b.hits - a.hits)
        .slice(0, 2)
        .map((s) => s.id);
}
for (const method of ["baseline", "keyword", "hybrid", "mapped"]) {
    let hits = 0,
        returned = 0,
        expected = 0,
        covered = 0,
        citations = 0;
    for (const [id, old, gold] of cases) {
        const topics =
            method === "baseline"
                ? old
                : method === "keyword"
                  ? keywords(id)
                  : method === "hybrid"
                    ? [...mapped(id), ...keywords(id)]
                    : mapped(id);
        const docs = retrieve(topics);
        const correct = docs.filter((s) => gold.includes(s.id)).length;
        if (correct) covered++;
        hits += correct;
        returned += docs.length;
        expected += gold.length;
        citations += ground(
            docs.map((s) => s.summary),
            docs,
        ).filter((g, i) => g.sourceId === docs[i].id).length;
    }
    if (method === "mapped" && (hits !== expected || returned !== hits || citations !== hits))
        throw Error("Unexpected retrieval or citation mapping");
    console.log({
        method,
        hits,
        returned,
        expected,
        covered,
        irrelevant: returned - hits,
        precision: hits / returned,
        recall: hits / expected,
        citations,
    });
}
const timings: number[] = [],
    preparation: number[] = [];
for (let i = 0; i < 10000; i++) {
    const q = questions[i % questions.length];
    if (!q.ai) continue;
    const start = performance.now();
    const docs = retrieve(q.topics);
    timings.push(performance.now() - start);
    request({
        question: q.text,
        evidence: { goals: ["Strength"] },
        actions: [q.action, ...docs.map((d) => d.summary)],
    });
    preparation.push(performance.now() - start);
}
for (const times of [timings, preparation])
    console.log("p95 ms", times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)]);
if (process.argv.includes("--links")) {
    for (const s of catalog) {
        const response = await fetch(s.url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
        const html = await response?.text();
        const ok = response?.status === 200 && html && !/checking your browser|captcha challenge/i.test(html);
        console.log(
            s.id,
            response?.status,
            ok ? "inspect title and scope manually" : "review required",
            s.url,
        );
        if (!ok) process.exitCode = 1;
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
}
