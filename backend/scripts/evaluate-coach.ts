import "dotenv/config";
import { createGroqProvider } from "../src/services/ai/groq.provider.ts";
import { questions, retrieve } from "../src/services/coach/catalog.ts";
import { request, select } from "../src/services/coach/model.ts";
if (process.env.GT_COACH_EVAL !== "synthetic") throw Error("Opt in with GT_COACH_EVAL=synthetic");
for (const id of ["protein", "recover"]) {
    const q = questions.find((q) => q.id === id)!;
    const knowledge = retrieve(q.topics).map((s) => s.summary);
    const actions = [q.action, ...knowledge, "Review more comparable observations before drawing conclusions."];
    const evidence =
        id === "protein"
            ? { goals: ["Muscle Gain"] }
            : { days: 10, rpe: 8, feedback: [{ fatigue: 4, energy: 2 }] };
    try {
        const { usage, latencyMs, output } = await createGroqProvider().generateStructured(
            request({ question: q.text, evidence, knowledge, actions }),
        );
        console.log({ id, usage, latencyMs, actions: select(output, actions) });
    } catch (error) {
        console.log(id, (error as { code: string }).code ?? "invalid");
        process.exitCode = 1;
    }
}
