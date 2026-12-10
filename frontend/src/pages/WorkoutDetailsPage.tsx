import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link, useParams } from "react-router-dom";

import { useWorkoutDetails } from "../hooks/useWorkoutDetails";
import { useExercises } from "../hooks/useExercises";

import { formatDateTime } from "../utils/date";

import {
    formatWeight,
    formatNumber,
    formatDuration,
    formatDistance
} from "../utils/format";


function WorkoutDetails({ sessionId }: { sessionId: string }) {

    const {
        workout,
        summary,
        loading,
        error,
        refresh
    } = useWorkoutDetails(sessionId);

    const exerciseLibrary = useExercises();

    const exerciseMap = new Map(
        exerciseLibrary.exercises.map(exercise => [
            exercise.slug,
            exercise
        ])
    );


    return (

        <div className="journal-layout detail-layout space-y-6">

            <header className="detail-actions">
                <Link to="/history" className="text-primary-text">
                    Back to Workout History
                </Link>

                <button
                    onClick={() => {
                        refresh();
                        exerciseLibrary.refresh();
                    }}
                    disabled={loading}
                >
                    Refresh Details
                </button>
            </header>


            {loading && <LoadingState>Loading workout details…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}


            {!loading && !error && workout && (

                <>

                    {/* Workout information */}

                    <section className="space-y-2 rounded-card bg-surface p-4">

                        <h1 className="text-2xl font-bold">
                            {workout.split}
                        </h1>

                        <p>Day {workout.day}</p>

                        <p>Status: {workout.status}</p>

                        <p>
                            Started: {formatDateTime(workout.startedAt)}
                        </p>

                        {workout.completedAt && (
                            <p>
                                Finished: {formatDateTime(workout.completedAt)}
                            </p>
                        )}

                        {workout.skipReason && (
                            <p>Skip reason: {workout.skipReason}</p>
                        )}

                    </section>


                    {/* Workout summary */}

                    {summary && (

                        <section className="space-y-2 rounded-card bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Workout Summary
                            </h2>

                            <p>
                                Duration: {formatDuration(
                                    summary.workoutDurationMinutes
                                )}
                            </p>

                            <p>
                                Exercises performed: {summary.totalExercisesPerformed}
                                {" / "}
                                {summary.totalExercises}
                            </p>

                            <p>
                                Skipped exercises: {summary.totalSkippedExercises}
                            </p>

                            <p>
                                Completed sets: {summary.totalCompletedSets}
                            </p>

                            <p>Total reps: {summary.totalReps}</p>

                            <p>
                                Training volume: {formatNumber(summary.totalVolume)} kg
                            </p>

                            <p>
                                Exercise duration: {summary.totalExerciseDurationSeconds}s
                            </p>

                            <p>
                                Cardio segments: {summary.totalCardioSegments}
                            </p>

                            <p>
                                Cardio duration: {formatDuration(summary.totalCardioMinutes)}
                            </p>

                            <p>
                                Cardio distance: {formatDistance(summary.totalCardioDistance)}
                            </p>

                        </section>

                    )}


                    {/* Exercises */}

                    <section className="space-y-4">

                        <h2 className="text-xl font-bold">
                            Exercises
                        </h2>

                        {workout.exercises.length === 0 && (
                            <EmptyState>No exercises recorded.</EmptyState>
                        )}

                        {workout.exercises.map((exercise, index) => (

                            <article
                                key={`${index}-${exercise.exerciseSlug}`}
                                className="space-y-3 rounded-card border border-border bg-surface p-4"
                            >

                                <Link
                                    to={`/exercises/${encodeURIComponent(exercise.exerciseSlug)}`}
                                    className="text-lg font-bold text-primary-text"
                                >
                                    {exerciseMap.get(
                                        exercise.exerciseSlug
                                    )?.name ?? exercise.exerciseSlug}
                                </Link>

                                <p>
                                    {exercise.slotName ?? "Extra Exercise"}
                                </p>

                                <p>{exercise.trackingType}</p>

                                {exercise.perSide && (
                                    <p>Recorded per side</p>
                                )}

                                {exercise.skipped && (
                                    <p className="text-warning">
                                        Exercise skipped
                                    </p>
                                )}


                                {/* Recorded sets */}

                                {exercise.sets.map(set => (

                                    <div
                                        key={set.setNumber}
                                        className="space-y-1 rounded-input bg-fill p-3"
                                    >

                                        <div className="flex justify-between">

                                            <span>Set {set.setNumber}</span>

                                            <span className={
                                                set.completed
                                                    ? "text-success"
                                                    : "text-text-secondary"
                                            }>
                                                {set.completed
                                                    ? "Completed"
                                                    : "Incomplete"}
                                            </span>

                                        </div>

                                        {set.weight !== undefined && (
                                            <p>Weight: {formatWeight(set.weight)}</p>
                                        )}

                                        {set.reps !== undefined && (
                                            <p>Reps: {set.reps}</p>
                                        )}

                                        {set.durationSeconds !== undefined && (
                                            <p>Duration: {set.durationSeconds}s</p>
                                        )}

                                    </div>

                                ))}

                                {exercise.notes && (
                                    <p>Notes: {exercise.notes}</p>
                                )}

                            </article>

                        ))}

                    </section>


                    {/* Cardio */}

                    <section className="space-y-3 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Cardio
                        </h2>

                        {workout.cardio.length === 0 && (
                            <EmptyState>No cardio recorded.</EmptyState>
                        )}

                        {workout.cardio.map((cardio, index) => (

                            <article
                                key={index}
                                className="space-y-1 rounded-input bg-fill p-3"
                            >

                                <h3 className="font-semibold">
                                    {cardio.type}
                                </h3>

                                <p>Intensity: {cardio.intensity}</p>

                                <p>
                                    Duration: {formatNumber(cardio.durationMinutes)} min
                                </p>

                                {cardio.distance !== undefined && (
                                    <p>Distance: {formatDistance(cardio.distance)}</p>
                                )}

                                {cardio.speed !== undefined && (
                                    <p>Speed: {cardio.speed} km/h</p>
                                )}

                                {cardio.incline !== undefined && (
                                    <p>Incline: {cardio.incline}%</p>
                                )}

                                {cardio.resistance !== undefined && (
                                    <p>Resistance: {cardio.resistance}</p>
                                )}

                                {cardio.notes && (
                                    <p>Notes: {cardio.notes}</p>
                                )}

                            </article>

                        ))}

                    </section>


                    {/* Workout notes */}

                    {workout.notes && (

                        <section className="space-y-2 rounded-card bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Workout Notes
                            </h2>

                            <p className="whitespace-pre-wrap">
                                {workout.notes}
                            </p>

                        </section>

                    )}

                </>

            )}

        </div>

    );

}


export default function WorkoutDetailsPage() {

    const { sessionId = "" } = useParams<{
        sessionId: string;
    }>();

    return (
        <WorkoutDetails
            key={sessionId}
            sessionId={sessionId}
        />
    );

}
