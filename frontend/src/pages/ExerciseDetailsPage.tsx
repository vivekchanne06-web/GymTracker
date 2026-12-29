import { Muscles } from "../features/Body";
import { Facts } from "../components/ui/Kit";
import TrendChart from "../components/common/TrendChart";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link, useParams } from "react-router-dom";

import { useExerciseDetails } from "../hooks/useExerciseDetails";

import { formatDate } from "../utils/date";

import { formatWeight, formatNumber } from "../utils/format";

function ExerciseDetails({ slug }: { slug: string }) {
    const { exercise, alternatives, previousPerformance, progress, loading, error, refresh } =
        useExerciseDetails(slug);

    return (
        <div className="journal-layout detail-layout space-y-5">
            <header className="detail-actions">
                <Link to="/exercises" className="text-primary-text">
                    Back to Exercises
                </Link>

                <button onClick={refresh} disabled={loading}>
                    Refresh
                </button>
            </header>

            {loading && <LoadingState>Loading exercise…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">
                    {error}
                </p>
            )}

            {!loading && !error && exercise && (
                <>
                    {/* Exercise information */}

                    <section className="space-y-2 rounded-card bg-surface p-4">
                        <h1 className="text-2xl font-bold">{exercise.name}</h1>

                        <div className="movement">
                            <Muscles size={180} names={exercise.primaryMuscles} />
                            <div>
                                <strong>
                                    {exercise.difficulty} · {exercise.equipment}
                                </strong>
                                <ol className="list-decimal pl-5 space-y-2">
                                    {exercise.instructions?.map((step, index) => (
                                        <li key={index}>{step}</li>
                                    ))}
                                </ol>
                            </div>
                        </div>

                        <p>Type: {exercise.exerciseType}</p>

                        <p>Tracking: {exercise.trackingType}</p>

                        <p>Primary muscles: {exercise.primaryMuscles.join(", ")}</p>

                        <p>Secondary muscles: {exercise.secondaryMuscles.join(", ") || "None"}</p>
                    </section>

                    {/* Personal records */}

                    <section className="space-y-2 rounded-card bg-surface p-4">
                        <h2 className="records text-xl font-bold">Personal Records</h2>

                        {progress && progress.totalWorkouts > 0 ? (
                            <>
                                <p>Total workouts: {progress.totalWorkouts}</p>

                                {progress.profiles.map((p, i) => (
                                    <section key={i}>
                                        <h3>Comparable group {i + 1}</h3>
                                        <Facts
                                            value={{
                                                tracking: p.mode,
                                                equipment: p.equipment,
                                                load: p.basis,
                                                side: p.side,
                                                context: p.equipmentContextId,
                                            }}
                                        />
                                        <small>{p.sufficiency.replaceAll("_", " ")}</small>
                                        <Facts
                                            value={Object.fromEntries(
                                                Object.entries(p.records).map(([k, r]) => [
                                                    k === "estimated1RMKg" ? "Estimated one-rep max (kg)" : k,
                                                    r.value,
                                                ]),
                                            )}
                                        />
                                    </section>
                                ))}
                            </>
                        ) : (
                            <EmptyState>No personal records yet.</EmptyState>
                        )}
                    </section>

                    {/* Previous performance */}

                    <section className="space-y-3 rounded-card bg-surface p-4">
                        <h2 className="text-xl font-bold">Previous Performance</h2>

                        {previousPerformance ? (
                            <>
                                <p>Date: {formatDate(previousPerformance.performedAt)}</p>

                                <p>Total sets: {previousPerformance.totalSets}</p>

                                <p>Maximum weight: {formatWeight(previousPerformance.maxWeight)}</p>

                                {previousPerformance.sets.map((set) => (
                                    <div key={set.setNumber} className="rounded-input bg-fill p-3">
                                        <p>Set {set.setNumber}</p>

                                        {set.weight !== undefined && (
                                            <p>Weight: {formatWeight(set.weight)}</p>
                                        )}

                                        {set.reps !== undefined && <p>Reps: {set.reps}</p>}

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
                        <h2 className="text-xl font-bold">Alternative Exercises</h2>

                        {alternatives.length === 0 && <EmptyState>No alternatives available.</EmptyState>}

                        {alternatives.map((alternative) => (
                            <Link
                                key={alternative._id}
                                to={`/exercises/${encodeURIComponent(alternative.slug)}`}
                                className="block rounded-input bg-fill p-3"
                            >
                                <p className="font-semibold">{alternative.name}</p>

                                <p>{alternative.equipment}</p>
                            </Link>
                        ))}
                    </section>

                    {progress && progress.profiles.length === 1 && (
                        <TrendChart
                            title="Session performance"
                            records={progress.history}
                            series={[
                                { key: "maxWeight", label: "Maximum load", unit: "kg" },
                                { key: "totalVolume", label: "Volume", unit: "kg" },
                                { key: "totalReps", label: "Repetitions", unit: "reps" },
                                { key: "totalDurationSeconds", label: "Duration", unit: "s" },
                            ]}
                        />
                    )}
                    {/* Progress history */}

                    <section className="space-y-3 rounded-card bg-surface p-4">
                        <h2 className="text-xl font-bold">Exercise Progress</h2>

                        {!progress?.history.length && <EmptyState>No progress recorded yet.</EmptyState>}

                        {progress?.history.map((item) => (
                            <Link
                                key={item.sessionId}
                                to={`/history/${item.sessionId}`}
                                className="block space-y-1 rounded-input bg-fill p-3"
                            >
                                <p className="font-semibold">{formatDate(item.date)}</p>

                                <p>Split: {item.split}</p>

                                <p>Sets: {item.totalSets}</p>

                                <p>Reps: {item.totalReps}</p>

                                <p>Weight: {formatWeight(item.maxWeight)}</p>

                                <p>Volume: {formatNumber(item.totalVolume)} kg × reps</p>

                                <p>Duration: {item.totalDurationSeconds}s</p>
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
