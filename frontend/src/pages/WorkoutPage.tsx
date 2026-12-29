import { onlineOnly } from "../offline/store";
import { Targets } from "../features/Completion";
import Dashboard from "./DashboardPage";
import Recommendations from "../features/Recommendations";
import { useEffect, useState } from "react";
import { formatTimer } from "../utils/format";
import { notify } from "../utils/notify";
import { LoadingState } from "../components/ui/Feedback";
import { confirmAction } from "../utils/confirm";
import { useRef } from "react";
import { useWorkoutDraft } from "../hooks/useWorkoutDraft";
import { Link, useNavigate } from "react-router-dom";

import { useWorkoutSession } from "../hooks/useWorkoutSession";
import { useRestTimer } from "../hooks/useRestTimer";
import WorkoutCardio from "../components/workout/WorkoutCardio";
import WorkoutExercises from "../components/workout/WorkoutExercises";
import RestTimer from "../components/workout/RestTimer";

import { formatDateTime } from "../utils/date";

function Clock({ start, pause, ms = 0 }: { start: string; pause?: string; ms?: number }) {
    const [now, tick] = useState(Date.now);
    useEffect(() => {
        const id = setInterval(() => tick(Date.now()), 1000);
        return () => clearInterval(id);
    }, []);
    return (
        <strong>
            {formatTimer(
                Math.max(0, Math.floor(((pause ? Date.parse(pause) : now) - Date.parse(start) - ms) / 1000)),
            )}
        </strong>
    );
}

export default function WorkoutPage() {
    // ==================== HOOKS ====================

    const workout = useWorkoutSession();

    const { session, loading, error } = workout;
    // ==================== LOADING ====================

    if (loading && !session) {
        return <LoadingState>Loading workout…</LoadingState>;
    }

    // ==================== NO ACTIVE WORKOUT ====================

    if (!session)
        return error ? (
            <div role="alert">
                {error}
                <button onClick={workout.refresh}>Retry</button>
            </div>
        ) : (
            <div className="stack">
                <Dashboard entry />
                <Recommendations />
            </div>
        );
    return <ActiveWorkout key={session._id} workout={workout} session={session} />;
}

function ActiveWorkout({
    workout,
    session,
}: {
    workout: ReturnType<typeof useWorkoutSession>;
    session: NonNullable<ReturnType<typeof useWorkoutSession>["session"]>;
}) {
    const restTimer = useRestTimer(session._id, 60, session.restTimer);

    const navigate = useNavigate();

    // ==================== STATE ====================

    const notes = useRef<HTMLTextAreaElement>(null);
    const { root: draftRoot, discard: discardDraft } = useWorkoutDraft(session._id, session.__v);

    const { error, busy, needsRefresh } = workout;

    const disabled = busy || needsRefresh;

    // ==================== FINISH WORKOUT ====================

    const handleFinish = async (outcome: "completed" | "partial" = "completed") => {
        if (disabled) return;

        if (
            !(await confirmAction(
                outcome === "partial"
                    ? "Save as partial without advancing rotation?"
                    : completedSets < totalSets
                      ? "Unfinished sets remain. Mark the workout complete?"
                      : "Finish this workout?",
            ))
        )
            return;

        const completedWorkout = await workout.finishWorkout({
            outcome,
            notes: notes.current?.value.trim() ?? "",
        });

        if (completedWorkout) {
            notify(onlineOnly ? "Workout saved on server" : "Workout saved on device");

            discardDraft();
            restTimer.reset();

            navigate(`/history/${completedWorkout._id}`);
        }
    };

    // ==================== CANCEL WORKOUT ====================

    const handleCancel = async () => {
        if (disabled) return;

        if (!(await confirmAction("Cancel this workout?"))) return;

        const cancelledWorkout = await workout.cancelWorkout();

        if (cancelledWorkout) {
            notify("Workout cancelled");

            discardDraft();
            restTimer.reset();

            navigate("/");
        }
    };

    // ==================== STATISTICS ====================

    const totalSets = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);

    const completedSets = session.exercises.reduce(
        (total, exercise) => total + exercise.sets.filter((set) => set.completed).length,
        0,
    );

    const skippedExercises = session.exercises.filter((exercise) => exercise.skipped).length;

    // ==================== PAGE ====================

    return (
        <div ref={draftRoot} className="workout-page space-y-6">
            {/* Workout header */}

            <header className="workout-heading">
                <p className="eyebrow">{session.planName || session.status}</p>
                <h1>{session.split}</h1>
                <div className="between">
                    <Link className="tap" to="/">
                        Minimize
                    </Link>
                    <Clock start={session.startedAt} pause={session.pausedAt} ms={session.pausedDurationMs} />
                    <button
                        disabled={disabled}
                        onClick={() => workout.change(session.pausedAt ? "resume" : "pause")}
                    >
                        {session.pausedAt ? "Resume workout" : "Pause workout"}
                    </button>
                    <a className="tap" href="#finish">
                        Finish
                    </a>
                </div>
                <details className="session-info">
                    <summary>Session details</summary>
                    <p>Started {formatDateTime(session.startedAt)}</p>
                    <button
                        onClick={() => {
                            void confirmAction("Reload workout and discard unsaved fields?").then((ok) => {
                                if (ok) {
                                    discardDraft();
                                    location.reload();
                                }
                            });
                        }}
                        disabled={busy}
                    >
                        Refresh Workout
                    </button>
                </details>
            </header>

            {/* Errors */}

            {error && (
                <p role="alert" className="text-danger">
                    {error}
                </p>
            )}

            {needsRefresh && (
                <p className="text-warning">
                    Refresh to load server values and discard unsaved fields before making changes.
                </p>
            )}

            {busy && <p>Saving workout…</p>}

            {/* Workout statistics */}

            <section className="workout-progress rounded-card bg-surface p-4">
                <div>
                    <h2>Workout progress</h2>
                    <strong>
                        {completedSets} / {totalSets} sets
                    </strong>
                </div>
                <progress
                    aria-label="Workout completion"
                    value={completedSets}
                    max={totalSets || 1}
                    className="w-full"
                />

                <p>
                    {session.exercises.length} exercises · {skippedExercises} skipped ·{" "}
                    {session.cardio.length} cardio segments
                </p>
            </section>

            <Targets session={session} />

            <RestTimer timer={restTimer} />

            {/* Exercise management */}

            <fieldset className="min-w-0 space-y-4" disabled={!!session.pausedAt}>
                <WorkoutExercises
                    session={session}
                    workout={workout}
                    onSetCompleted={(seconds) => {
                        if (seconds > 0) {
                            restTimer.start(seconds);
                        } else {
                            restTimer.reset();
                        }
                    }}
                />

                <WorkoutCardio session={session} workout={workout} />
            </fieldset>
            {/* Workout notes */}

            <section data-draft="workout" className="space-y-3 rounded-card bg-surface p-4">
                <h2 className="font-bold">Workout Notes</h2>

                <textarea
                    ref={notes}
                    name="notes"
                    defaultValue={session.notes ?? ""}
                    aria-label="Workout notes"
                    placeholder="Add workout notes..."
                    rows={4}
                    disabled={disabled}
                    className="w-full rounded-input border border-border bg-background p-3"
                />
            </section>

            <button
                id="finish"
                disabled={disabled || (!completedSets && !session.cardio.length)}
                onClick={() => handleFinish("partial")}
            >
                Finish partial
            </button>

            <div className="flex flex-wrap gap-3">
                <button
                    onClick={() => void handleFinish()}
                    disabled={disabled || (!completedSets && !session.cardio.length)}
                    className="rounded-button bg-primary px-5 py-3 text-primary-foreground"
                >
                    Finish Workout
                </button>

                <button
                    onClick={() => void handleCancel()}
                    disabled={disabled}
                    className="rounded-button bg-fill px-5 py-3 text-danger"
                >
                    Cancel Workout
                </button>
            </div>
        </div>
    );
}
