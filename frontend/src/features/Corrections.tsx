import { request, useAction } from "../api/client";
import { State } from "../components/ui/Kit";
import type { IWorkoutSession } from "../types/workoutSession.types";
import { confirmAction } from "../utils/confirm";
export default function Corrections({
    session: s,
    refresh,
}: {
    session: IWorkoutSession;
    refresh: () => void;
}) {
    const action = useAction();
    if (!["Completed", "Partially Completed"].includes(s.status)) return null;
    function correct(fields: object, exercise?: number, set?: number) {
        action.run(async () => {
            if (!(await confirmAction("Update this historical record and its analytics?"))) return;
            await request("/workout-history/" + s._id + "/correction", "PATCH", {
                version: s.__v,
                exercise,
                set,
                fields,
            });
            refresh();
        });
    }
    return (
        <details className="panel stack">
            <summary>Correct workout record</summary>
            <State query={action} />
            <form
                className="fields"
                onSubmit={(e) => {
                    e.preventDefault();
                    correct({ notes: new FormData(e.currentTarget).get("notes") || null });
                }}
            >
                <label>
                    Workout notes
                    <textarea name="notes" defaultValue={s.notes} />
                </label>
                <button>Correct notes</button>
            </form>
            <form
                className="fields"
                onSubmit={(e) => {
                    e.preventDefault();
                    const n = new FormData(e.currentTarget).get("seconds");
                    correct({ durationSeconds: n ? Number(n) : null });
                }}
            >
                <label>
                    Unpaused seconds (blank resets)
                    <input type="number" min="0" name="seconds" />
                </label>
                <button>Correct duration</button>
            </form>
            {s.exercises.map((ex, index) =>
                ex.sets
                    .filter((t) => t.completed)
                    .map((t) => (
                        <form
                            key={index + "-" + t.setNumber}
                            className="fields"
                            onSubmit={(e) => {
                                e.preventDefault();
                                const fields = Object.fromEntries(
                                    [...new FormData(e.currentTarget)].map(([k, v]) => [k, Number(v)]),
                                );
                                correct(fields, index, t.setNumber);
                            }}
                        >
                            <h3>
                                {ex.exerciseName || ex.exerciseSlug} · Set {t.setNumber}
                            </h3>
                            {(
                                [
                                    "weight",
                                    "reps",
                                    "durationSeconds",
                                    "resistance",
                                    "distance",
                                    "rpe",
                                    "rir",
                                    "additionalWeight",
                                    "assistanceWeight",
                                ] as const
                            )
                                .filter((k) => t[k] != null)
                                .map((k) => (
                                    <label key={k}>
                                        {k} {k === "weight" && (t.loadUnit || "kg")}
                                        <input
                                            name={k}
                                            type="number"
                                            step="any"
                                            required
                                            defaultValue={t[k]}
                                        />
                                    </label>
                                ))}
                            <button>Correct set</button>
                        </form>
                    )),
            )}
        </details>
    );
}
