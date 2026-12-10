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


export default function WorkoutPage() {

    // ==================== HOOKS ====================

    const workout = useWorkoutSession();

    const { session, loading, busy, error } = workout;
    // ==================== LOADING ====================

    if (loading && !session) {

        return <LoadingState>Loading workout…</LoadingState>;

    }


    // ==================== NO ACTIVE WORKOUT ====================

    if (!session) {

        return (

            <div className="space-y-4">

                {error ? (

                    <p role="alert" className="text-danger">{error}</p>

                ) : (

                    <h1 className="text-2xl font-bold">
                        No Active Workout
                    </h1>

                )}

                <button
                    onClick={() => void workout.refresh()}
                    disabled={busy}
                >
                    Refresh
                </button>

                <Link
                    to="/"
                    className="block text-primary-text"
                >
                    Back to Dashboard
                </Link>

            </div>

        );

    }


    return <ActiveWorkout key={session._id} workout={workout} session={session}/>;
}

function ActiveWorkout({workout, session}: { workout: ReturnType<typeof useWorkoutSession>; session: NonNullable<ReturnType<typeof useWorkoutSession>["session"]> }) {
    const restTimer = useRestTimer(session._id);

    const navigate = useNavigate();


    // ==================== STATE ====================

    const notes = useRef<HTMLTextAreaElement>(null);
    const {root: draftRoot, discard: discardDraft} = useWorkoutDraft(session._id, session.__v);

    const {
        error,
        busy,
        needsRefresh
    } = workout;

    const disabled = busy || needsRefresh;


    // ==================== FINISH WORKOUT ====================

    const handleFinish = async () => {

        if (disabled) return;

        if (!(await confirmAction("Finish this workout?"))) return;

        const completedWorkout = await workout.finishWorkout({
            notes: notes.current?.value.trim() ?? ""
        });

        if (completedWorkout) {
            notify("Workout saved");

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

    const totalSets = session.exercises.reduce(
        (total, exercise) => total + exercise.sets.length,
        0
    );

    const completedSets = session.exercises.reduce(
        (total, exercise) =>
            total + exercise.sets.filter(set => set.completed).length,
        0
    );

    const skippedExercises = session.exercises.filter(
        exercise => exercise.skipped
    ).length;


    // ==================== PAGE ====================

    return (

        <div ref={draftRoot} className="workout-page space-y-6">

            {/* Workout header */}

            <header className="workout-heading">
                <p className="eyebrow">Day {session.day} · {session.status}</p>
                <h1>{session.split}</h1>
                <p>Started {formatDateTime(session.startedAt)}</p>
                <button
                    onClick={() => void workout.refresh()}
                    disabled={busy}
                >
                    Refresh Workout
                </button>

            </header>


            {/* Errors */}

            {error && (

                <p role="alert" className="text-danger">
                    {error}
                </p>

            )}

            {needsRefresh && (

                <p className="text-warning">
                    Refresh your workout before making changes.
                </p>

            )}

            {busy && <p>Synchronizing workout...</p>}


            {/* Workout statistics */}

            <section className="workout-progress rounded-card bg-surface p-4">
                <div><h2>Workout progress</h2><strong>{completedSets} / {totalSets} sets</strong></div>
                <progress aria-label="Workout completion"
                    value={completedSets}
                    max={totalSets || 1}
                    className="w-full"
                />

            <p>{session.exercises.length} exercises · {skippedExercises} skipped · {session.cardio.length} cardio segments</p>
            </section>


            {/* Rest timer */}

            <RestTimer timer={restTimer} />


            {/* Exercise management */}

            <WorkoutExercises
                session={session}
                workout={workout}
                onSetCompleted={seconds => {

                    if (seconds > 0) {

                        restTimer.start(seconds);

                    } else {

                        restTimer.reset();

                    }

                }}
            />


            <WorkoutCardio
                session={session}
                workout={workout}
            />


            {/* Workout notes */}

            <section data-draft="workout" className="space-y-3 rounded-card bg-surface p-4">

                <h2 className="font-bold">
                    Workout Notes
                </h2>

                <textarea
                    ref={notes} name="notes" defaultValue={session.notes ?? ""}
                    aria-label="Workout notes" placeholder="Add workout notes..."
                    rows={4}
                    disabled={disabled}
                    className="w-full rounded-input border border-border bg-background p-3"
                />

            </section>


            {/* Workout actions */}

            <div className="flex flex-wrap gap-3">

                <button
                    onClick={() => void handleFinish()}
                    disabled={disabled || completedSets === 0}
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
