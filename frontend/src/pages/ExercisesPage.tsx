import Badge from "../components/ui/Badge";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link } from "react-router-dom";

import { useExercises } from "../hooks/useExercises";

import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType
} from "../types/exercise.types";


export default function ExercisesPage() {

    const {
        exercises,
        filters,
        loading,
        error,
        updateFilters,
        resetFilters,
        refresh
    } = useExercises();


    return (

        <div className="space-y-5">

            <h1 className="text-2xl font-bold">
                Exercise Library
            </h1>


            {/* Search */}

            <input
                type="search" aria-label="Search exercises"
                placeholder="Search exercises..."
                value={filters.search ?? ""}
                onChange={event => updateFilters({
                    search: event.target.value
                })}
                className="w-full rounded-input border border-border bg-surface p-3"
            />


            {/* Filters */}

            <div className="grid grid-cols-2 gap-3">

                <select
                    aria-label="Muscle group" value={filters.muscleGroup ?? ""}
                    onChange={event => updateFilters({
                        muscleGroup:
                            (event.target.value || undefined) as MuscleGroup | undefined
                    })}
                    className="rounded-input border border-border bg-surface p-3"
                >

                    <option value="">All Muscles</option>

                    {Object.values(MuscleGroup).map(value => (

                        <option key={value} value={value}>
                            {value}
                        </option>

                    ))}

                </select>


                <select
                    aria-label="Equipment" value={filters.equipment ?? ""}
                    onChange={event => updateFilters({
                        equipment:
                            (event.target.value || undefined) as Equipment | undefined
                    })}
                    className="rounded-input border border-border bg-surface p-3"
                >

                    <option value="">All Equipment</option>

                    {Object.values(Equipment).map(value => (

                        <option key={value} value={value}>
                            {value}
                        </option>

                    ))}

                </select>


                <select
                    aria-label="Exercise type" value={filters.exerciseType ?? ""}
                    onChange={event => updateFilters({
                        exerciseType:
                            (event.target.value || undefined) as ExerciseType | undefined
                    })}
                    className="rounded-input border border-border bg-surface p-3"
                >

                    <option value="">All Exercise Types</option>

                    {Object.values(ExerciseType).map(value => (

                        <option key={value} value={value}>
                            {value}
                        </option>

                    ))}

                </select>


                <select
                    aria-label="Tracking type" value={filters.trackingType ?? ""}
                    onChange={event => updateFilters({
                        trackingType:
                            (event.target.value || undefined) as TrackingType | undefined
                    })}
                    className="rounded-input border border-border bg-surface p-3"
                >

                    <option value="">All Tracking Types</option>

                    {Object.values(TrackingType).map(value => (

                        <option key={value} value={value}>
                            {value}
                        </option>

                    ))}

                </select>

            </div>


            {/* Actions */}

            <div className="flex gap-4">

                <button onClick={resetFilters}>
                    Reset Filters
                </button>

                <button onClick={refresh} disabled={loading}>
                    Refresh
                </button>

            </div>


            {/* Loading and errors */}

            {loading && <LoadingState>Loading exercises…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}


            {/* Exercise list */}

            {!loading && !error && (

                <>

                    <p>Total exercises: {exercises.length}</p>

                    {exercises.length === 0 && (
                        <EmptyState>No exercises found.</EmptyState>
                    )}

                    <div className="grid gap-3 md:grid-cols-2">

                        {exercises.map(exercise => (

                            <Link
                                key={exercise._id}
                                to={`/exercises/${encodeURIComponent(exercise.slug)}`}
                                className="exercise-tile space-y-2 rounded-card border border-border bg-surface p-4"
                            >

                                <h2 className="font-bold">
                                    {exercise.name}
                                </h2>

                                <Badge>{exercise.equipment}</Badge>

                                <span className="ml-2 text-sm text-text-secondary">{exercise.exerciseType}</span>

                                <p>
                                    Muscles: {exercise.primaryMuscles.join(", ")}
                                </p>

                                <p>{exercise.trackingType}</p>

                            </Link>

                        ))}

                    </div>

                </>

            )}

        </div>

    );

}
