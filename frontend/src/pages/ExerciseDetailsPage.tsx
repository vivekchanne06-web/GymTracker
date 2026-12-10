import TrendChart from "../components/common/TrendChart";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link, useParams } from "react-router-dom";

import {
    useExerciseDetails
} from "../hooks/useExerciseDetails";

import { formatDate } from "../utils/date";

import {
    formatWeight,
    formatNumber
} from "../utils/format";


function ExerciseDetails({ slug }: { slug: string }) {

    const {
        exercise,
        alternatives,
        previousPerformance,
        progress,
        loading,
        error,
        refresh
    } = useExerciseDetails(slug);


    return (

        <div className="journal-layout detail-layout space-y-5">

            <header className="detail-actions">
                <Link to="/exercises" className="text-primary-text">
                    Back to Exercises
                </Link>

                <button
                    onClick={refresh}
                    disabled={loading}
                >
                    Refresh
                </button>
            </header>


            {loading && <LoadingState>Loading exercise…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}


            {!loading && !error && exercise && (

                <>

                    {/* Exercise information */}

                    <section className="space-y-2 rounded-card bg-surface p-4">

                        <h1 className="text-2xl font-bold">
                            {exercise.name}
                        </h1>

                        <p>Equipment: {exercise.equipment}</p>

                        <p>Type: {exercise.exerciseType}</p>

                        <p>Tracking: {exercise.trackingType}</p>

                        <p>
                            Primary muscles: {exercise.primaryMuscles.join(", ")}
                        </p>

                        <p>
                            Secondary muscles: {exercise.secondaryMuscles.join(", ") || "None"}
                        </p>

                    </section>


                    {/* Personal records */}

                    <section className="space-y-2 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Personal Records
                        </h2>

                        {progress && progress.totalWorkouts > 0 ? (

                            <>

                                <p>
                                    Total workouts: {progress.totalWorkouts}
                                </p>

                                <p>
                                    Maximum weight: {formatWeight(
                                        progress.personalRecords.maxWeight
                                    )}
                                </p>

                                <p>
                                    Maximum reps: {progress.personalRecords.maxReps}
                                </p>

                                <p>
                                    Maximum volume: {formatNumber(
                                        progress.personalRecords.maxVolume
                                    )} kg
                                </p>

                                <p>
                                    Longest set: {progress.personalRecords.maxDurationSeconds}s
                                </p>

                            </>

                        ) : (

                            <EmptyState>No personal records yet.</EmptyState>

                        )}

                    </section>


                    {/* Previous performance */}

                    <section className="space-y-3 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Previous Performance
                        </h2>

                        {previousPerformance ? (

                            <>

                                <p>
                                    Date: {formatDate(previousPerformance.performedAt)}
                                </p>

                                <p>
                                    Total sets: {previousPerformance.totalSets}
                                </p>

                                <p>
                                    Maximum weight: {formatWeight(
                                        previousPerformance.maxWeight
                                    )}
                                </p>

                                {previousPerformance.sets.map(set => (

                                    <div
                                        key={set.setNumber}
                                        className="rounded-input bg-fill p-3"
                                    >

                                        <p>Set {set.setNumber}</p>

                                        {set.weight !== undefined && (
                                            <p>Weight: {formatWeight(set.weight)}</p>
                                        )}

                                        {set.reps !== undefined && (
                                            <p>Reps: {set.reps}</p>
                                        )}

                                        {set.durationSeconds !== undefined && (
                                            <p>Duration: {set.durationSeconds}s</p>
                                        )}

                                        {set.perSide && <p>Per side</p>}

                                    </div>

                                ))}

                                <Link
                                    to={`/history/${previousPerformance.sessionId}`}
                                    className="text-primary-text"
                                >
                                    View Previous Workout
                                </Link>

                            </>

                        ) : (

                            <EmptyState>No previous performance recorded.</EmptyState>

                        )}

                    </section>


                    {/* Alternatives */}

                    <section className="space-y-3 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Alternative Exercises
                        </h2>

                        {alternatives.length === 0 && (
                            <EmptyState>No alternatives available.</EmptyState>
                        )}

                        {alternatives.map(alternative => (

                            <Link
                                key={alternative._id}
                                to={`/exercises/${encodeURIComponent(alternative.slug)}`}
                                className="block rounded-input bg-fill p-3"
                            >

                                <p className="font-semibold">
                                    {alternative.name}
                                </p>

                                <p>{alternative.equipment}</p>

                            </Link>

                        ))}

                    </section>


                    {progress && <TrendChart title="Session performance" records={progress.history} series={[{key:"maxWeight",label:"Maximum load",unit:"kg"},{key:"totalVolume",label:"Volume",unit:"kg"},{key:"totalReps",label:"Repetitions",unit:"reps"},{key:"totalDurationSeconds",label:"Duration",unit:"s"}]}/>}
                    {/* Progress history */}

                    <section className="space-y-3 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Exercise Progress
                        </h2>

                        {!progress?.history.length && (
                            <EmptyState>No progress recorded yet.</EmptyState>
                        )}

                        {progress?.history.map(item => (

                            <Link
                                key={item.sessionId}
                                to={`/history/${item.sessionId}`}
                                className="block space-y-1 rounded-input bg-fill p-3"
                            >

                                <p className="font-semibold">
                                    {formatDate(item.date)}
                                </p>

                                <p>Split: {item.split}</p>

                                <p>Sets: {item.totalSets}</p>

                                <p>Reps: {item.totalReps}</p>

                                <p>Weight: {formatWeight(item.maxWeight)}</p>

                                <p>
                                    Volume: {formatNumber(item.totalVolume)} kg
                                </p>

                                <p>
                                    Duration: {item.totalDurationSeconds}s
                                </p>

                            </Link>

                        ))}

                    </section>

                </>

            )}

        </div>

    );

}


export default function ExerciseDetailsPage() {

    const { slug = "" } = useParams<{ slug: string }>();

    return <ExerciseDetails key={slug} slug={slug} />;

}
