import Badge from "../components/ui/Badge";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link } from "react-router-dom";

import { useWorkoutHistory } from "../hooks/useWorkoutHistory";

import { WorkoutStatus } from "../types/workoutSession.types";

import type {
    WorkoutHistoryStatus
} from "../types/workoutHistory.types";

import { formatDateTime } from "../utils/date";


export default function WorkoutHistoryPage() {

    const {
        workouts,
        pagination,
        filters,
        loading,
        error,
        setStatus,
        setLimit,
        nextPage,
        previousPage,
        refresh
    } = useWorkoutHistory();


    return (

        <div className="space-y-5">

            <h1 className="text-2xl font-bold">
                Workout History
            </h1>


            {/* Filters */}

            <div className="flex flex-wrap gap-3">

                <select
                    aria-label="Session status" value={filters.status}
                    onChange={event => setStatus(
                        event.target.value as WorkoutHistoryStatus
                    )}
                    className="rounded-input border border-border bg-surface p-3"
                >

                    <option value={WorkoutStatus.COMPLETED}>
                        Completed
                    </option>

                    <option value={WorkoutStatus.SKIPPED}>
                        Skipped
                    </option>

                    <option value={WorkoutStatus.CANCELLED}>
                        Cancelled
                    </option>

                </select>


                <select
                    aria-label="Workouts per page" value={filters.limit}
                    onChange={event => setLimit(
                        Number(event.target.value)
                    )}
                    className="rounded-input border border-border bg-surface p-3"
                >

                    {[10, 20, 50].map(limit => (

                        <option key={limit} value={limit}>
                            {limit} per page
                        </option>

                    ))}

                </select>


                <button
                    onClick={refresh}
                    disabled={loading}
                >
                    Refresh
                </button>

            </div>


            {loading && <LoadingState>Loading workout history…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}


            {!loading && !error && (

                <>

                    <p>
                        Total workouts: {pagination?.total ?? 0}
                    </p>


                    {workouts.length === 0 && (
                        <EmptyState>No workouts found.</EmptyState>
                    )}


                    {/* Workout list */}

                    {workouts.map(workout => (

                        <Link
                            key={workout._id}
                            to={`/history/${workout._id}`}
                            className="block space-y-2 rounded-card border border-border bg-surface p-4"
                        >

                            <h2 className="text-lg font-bold">
                                {workout.split}
                            </h2>

                            <p>Day {workout.day}</p>

                            <Badge>{workout.status}</Badge>

                            <p>
                                Started: {formatDateTime(workout.startedAt)}
                            </p>

                            {workout.completedAt && (
                                <p>
                                    Finished: {formatDateTime(workout.completedAt)}
                                </p>
                            )}

                            {workout.notes && (
                                <p>Notes: {workout.notes}</p>
                            )}

                            {workout.skipReason && (
                                <p>Reason: {workout.skipReason}</p>
                            )}

                        </Link>

                    ))}


                    {/* Pagination */}

                    {pagination && pagination.total > 0 && (

                        <div className="flex items-center justify-between gap-3">

                            <button
                                onClick={previousPage}
                                disabled={!pagination.hasPreviousPage}
                            >
                                Previous
                            </button>

                            <span>
                                Page {pagination.page} of {pagination.totalPages}
                            </span>

                            <button
                                onClick={nextPage}
                                disabled={!pagination.hasNextPage}
                            >
                                Next
                            </button>

                        </div>

                    )}

                </>

            )}

        </div>

    );

}
