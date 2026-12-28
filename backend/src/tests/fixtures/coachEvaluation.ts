import { questions, retrieve } from "../../services/coach/catalog.ts";
import { planTopics } from "../../services/coach/knowledge.ts";
import { request, select, programIndices } from "../../services/coach/model.ts";
export function scenario(id: "protein" | "recover" | "program") {
    if (id === "program") {
        const plan = { split: "full-body", mode: "rotation", days: 2, minutes: 30, preferred: ["Squat"] };
        const choices = [
            ["squat", "Quads", "Squat"], ["push-up", "Chest", "Horizontal Push"],
            ["inverted-row", "Back", "Horizontal Pull"], ["bridge", "Glutes", "Hip Extension"],
        ].map(([slug, muscle, movementPattern]) => ({ slug, primaryMuscles: [muscle], movementPattern,
            equipment: "Bodyweight", trackingType: "Reps", exerciseType: "Calisthenics" }));
        const evidence = { goals: ["Strength"], onboarding: { experience: "Beginner" } };
        const knowledge = retrieve(planTopics(plan.split)).map(s => s.summary);
        const context = { question: "Build a workout program", evidence, knowledge };
        const input = request(context, plan);
        input.context = JSON.stringify({ context, plan, choices });
        return { input, score(output: unknown) {
            const days = programIndices(output, plan, choices.length);
            const coverage = [0, 1, 2].every(i => days.flat().includes(i));
            const fullBody = days.every(day => day.some(i => i === 0 || i === 3) && day.some(i => i === 1 || i === 2));
            return { days, coverage, fullBody, passed: coverage && fullBody };
        }};
    }
    const q = questions.find(q => q.id === id)!;
    const knowledge = retrieve(q.topics).map(s => s.summary);
    const actions = [q.action, ...knowledge, "Review more comparable observations before drawing conclusions."];
    const evidence = id === "protein" ? { goals: ["Muscle Gain"] }
        : { days: 10, rpe: 8, feedback: [{ fatigue: 4, energy: 2 }] };
    return { input: request({ question: q.text, evidence, actions }), score(output: unknown) {
        const indices = select(output, actions).map(action => actions.indexOf(action));
        return { indices, passed: indices.includes(id === "protein" ? 1 : 2) };
    }};
}
