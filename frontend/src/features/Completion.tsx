import { useState } from "react";
import { Link } from "react-router-dom";
import { request, useAction, useRead } from "../api/client";
import { Buddy, Facts, State } from "../components/ui/Kit";
import type { IWorkoutSession } from "../types/workoutSession.types";
export default function Completion({ session: s }: { session: IWorkoutSession }) {
    const a = useAction(),
        [saved, set] = useState(false);
    if (!["Completed", "Partially Completed"].includes(s.status)) return null;
    return (
        <section className="panel stack">
            <Buddy celebrate />
            <h2>{s.status}</h2>
            <p>
                {s.exercises.filter((e) => e.sets.length && e.sets.every((t) => t.completed)).length}{" "}
                exercises fully logged ·{" "}
                {s.exercises.flatMap((e) => e.sets).filter((t) => t.completed).length} sets completed
            </p>
            <Link className="tap" to="/">
                Back to Today
            </Link>
            <State query={a} />
            {saved ? (
                <p>Feedback saved</p>
            ) : (
                <details>
                    <summary>Optional feedback</summary>
                    <form
                        className="fields"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const feedback = Object.fromEntries(
                                [...new FormData(e.currentTarget)]
                                    .filter(([, v]) => v)
                                    .map(([k, v]) => [k, Number(v)]),
                            );
                            a.run(async () => {
                                await request("/workouts/" + s._id + "/feedback", "PATCH", {
                                    version: s.__v,
                                    feedback,
                                });
                                set(true);
                            });
                        }}
                    >
                        {["difficulty", "energy", "fatigue"].map((k) => (
                            <label key={k}>
                                {k} (1–5)
                                <input name={k} type="number" min="1" max="5" />
                            </label>
                        ))}
                        <button>Save feedback</button>
                    </form>
                </details>
            )}
        </section>
    );
}
export function Targets({ session: s }: { session: IWorkoutSession }) {
    const q = useRead<{
        recommendedExercises: unknown[];
        recommendedCardio: unknown[];
        decisions: unknown[];
    }>(s.aiRecommendationLink ? "/ai/outcomes/" + s._id : null);
    return s.aiRecommendationLink ? (
        <details className="panel">
            <summary>AI suggestions and choices · original plan</summary>
            <State query={q} />
            <Facts value={q.data?.decisions} />
            <Facts value={q.data?.recommendedExercises} />
            <Facts value={q.data?.recommendedCardio} />
        </details>
    ) : null;
}
