import { Activity, ArrowRight, RotateCw } from "lucide-react";
import Sheet from "../components/ui/Sheet";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useDashboard } from "../hooks/useDashboard";

import {
    startWorkout,
    skipTodayWorkout
} from "../services/workoutSession.service";

import { getErrorMessage } from "../utils/apiError";

import {
    formatDate
} from "../utils/date";

import {
    formatWeight,
    formatMeasurement,
    formatPercentage,
    formatDuration,
    formatNumber
} from "../utils/format";


export default function DashboardPage() {

    // ==================== HOOKS ====================

    const {
        dashboard,
        loading,
        error,
        refresh
    } = useDashboard();

    const [skipOpen, setSkipOpen] = useState(false);
    const [reason, setReason] = useState("");
    const navigate = useNavigate();


    // ==================== STATE ====================

    const [mutating, setMutating] = useState(false);

    const [actionError, setActionError] =
        useState<string | null>(null);

    const requestLock = useRef(false);


    // ==================== WORKOUT ACTIONS ====================

    const handleStartWorkout = async () => {

        if (
            requestLock.current ||
            loading ||
            error ||
            !dashboard?.today.canStartWorkout
        ) {
            return;
        }

        requestLock.current = true;

        setMutating(true);
        setActionError(null);

        try {

            await startWorkout();

            navigate("/workout");

        } catch (error) {

            setActionError(getErrorMessage(error));

            refresh();

        } finally {

            requestLock.current = false;
            setMutating(false);

        }

    };


    const handleSkipWorkout = async () => {

        if (
            requestLock.current ||
            loading ||
            error ||
            !dashboard?.today.canSkipWorkout
        ) {
            return;
        }

        requestLock.current = true;

        setMutating(true);
        setActionError(null);

        try {

            await skipTodayWorkout({reason: reason.trim() || undefined});
            setSkipOpen(false);
            setReason("");

        } catch (error) {

            setActionError(getErrorMessage(error));

        } finally {

            refresh();

            requestLock.current = false;
            setMutating(false);

        }

    };


    // ==================== LOADING STATE ====================

    if (loading && !dashboard) {

        return <LoadingState>Loading dashboard…</LoadingState>;

    }


    // ==================== INITIAL ERROR ====================

    if (!dashboard) {

        return (

            <div className="space-y-3">

                <p role="alert" className="text-danger">
                    {error ?? "Dashboard unavailable"}
                </p>

                <button onClick={refresh}>
                    Try Again
                </button>

            </div>

        );

    }


    // ==================== DERIVED DATA ====================

    const {
        profile,
        today,
        activeWorkout,
        nextWorkoutPlan,
        attendance,
        recentWorkouts,
        latestWorkoutSummary,
        bodyComposition,
        bodyProgress
    } = dashboard;

    const busy = loading || mutating;


    // ==================== PAGE ====================

    return (

        <div className="dashboard-grid">
            <header className="dashboard-heading">
                <div><p className="eyebrow">{formatDate(today.date)}</p>
                <h1>Training overview</h1>
                {profile && <p className="text-text-secondary">Welcome back, {profile.name}.</p>}</div>
                <button aria-label="Refresh dashboard" disabled={busy} onClick={refresh}><RotateCw size={18}/></button>
            </header>
            {skipOpen && <Sheet title="Skip today's workout?" onClose={() => {if (!busy) setSkipOpen(false)}}>
                <label>Reason (optional)<input className="sheet-input" value={reason} onChange={e => setReason(e.target.value)}/></label>
                {actionError && <p role="alert">{actionError}</p>}
                <div className="flex gap-2"><button className="sheet-close" disabled={busy} onClick={() => setSkipOpen(false)}>Go back</button>
                <button className="primary-action" disabled={busy} onClick={handleSkipWorkout}>Skip workout</button></div>
            </Sheet>}
            {/* Errors */}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}

            {actionError && (
                <p role="alert" className="text-danger">{actionError}</p>
            )}


            {/* Today's Workout */}

            <section className="session-hero">
                <div aria-hidden="true" className="plate-art"><i/><i/><i/></div>
                <p className="eyebrow"><Activity size={16}/> Today's workout</p>
                <h2>{activeWorkout?.split ?? nextWorkoutPlan?.name ?? today.status}</h2>
                <p className="hero-meta">{today.status}{nextWorkoutPlan && ` · Day ${nextWorkoutPlan.day} · ${nextWorkoutPlan.exercises.length} exercise slots`}{activeWorkout && ` · ${activeWorkout.exercises.length} exercises`}</p>
                <div className="flex flex-wrap gap-3">

                    {today.canStartWorkout && (

                        <button
                            disabled={busy || Boolean(error)}
                            onClick={() => void handleStartWorkout()}
                            className="rounded-button bg-primary px-4 py-3 text-primary-foreground"
                        >
                            Start Workout <ArrowRight size={17}/>
                        </button>

                    )}


                    {today.canResumeWorkout && (

                        <button
                            disabled={busy || Boolean(error)}
                            onClick={() => navigate("/workout")}
                            className="rounded-button bg-primary px-4 py-3 text-primary-foreground"
                        >
                            Resume Workout
                        </button>

                    )}


                    {today.canSkipWorkout && (

                        <button
                            disabled={busy || Boolean(error)}
                            onClick={() => setSkipOpen(true)}
                            className="rounded-button bg-fill px-4 py-3"
                        >
                            Skip Workout
                        </button>

                    )}

                </div>

            </section>


            {/* Profile Setup */}

            {!profile && (

                <section className="space-y-2 rounded-card bg-surface p-4">

                    <h2 className="font-bold">
                        Complete Your Profile
                    </h2>

                    <p>
                        Add your personal information and fitness goals.
                    </p>

                    <Link to="/profile" className="text-primary-text">
                        Set Up Profile
                    </Link>

                </section>

            )}


            {/* Attendance */}

            <section className="space-y-2 rounded-card bg-surface p-4">

                <h2 className="text-xl font-bold">
                    Attendance
                </h2>

                <div className="attendance-metrics">{[
                    ["Completed", attendance.completedDays], ["Skipped", attendance.skippedDays],
                    ["Cancelled", attendance.cancelledDays], ["Rest", attendance.restDays]
                ].map(([label, count]) => <div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>
                {attendance.calendar.length > 0 && <div className="attendance-strip" aria-label="Recent attendance">
                    {attendance.calendar.slice(-28).map(day => <span key={day.date} data-status={day.status} title={day.date + " · " + day.status}/>)}
                </div>}
                <Link to="/calendar" className="text-primary-text">
                    View Calendar
                </Link>

            </section>


            {/* Body Composition */}

            <section className="space-y-2 rounded-card bg-surface p-4">

                <h2 className="text-xl font-bold">
                    Body Composition
                </h2>

                <div className="stat-row"><span>Weight</span><strong>{formatWeight(bodyComposition?.weight)}</strong></div>

                <div className="stat-row"><span>Waist</span><strong>{formatMeasurement(bodyComposition?.waist)}</strong></div>

                <div className="stat-row"><span>BMI</span><strong>{bodyComposition?.bmi ?? "N/A"}</strong></div>

                <div className="stat-row"><span>Body fat</span><strong>{formatPercentage(bodyComposition?.bodyFatPercentage)}</strong></div>

                <div className="stat-row"><span>Lean mass</span><strong>{formatWeight(bodyComposition?.leanBodyMass)}</strong></div>

                <Link to="/measurements" className="text-primary-text">
                    Record Measurements
                </Link>

            </section>


            {/* Body Progress */}

            <section className="space-y-2 rounded-card bg-surface p-4">

                <h2 className="text-xl font-bold">
                    Body Progress
                </h2>

                {bodyProgress ? (

                    <>

                        <div className="stat-row"><span>Tracking days</span><strong>{bodyProgress.trackingDays}</strong></div>

                        <div className="stat-row"><span>Starting weight</span><strong>{formatWeight(bodyProgress.weight.starting)}</strong></div>

                        <div className="stat-row"><span>Current weight</span><strong>{formatWeight(bodyProgress.weight.current)}</strong></div>

                        <div className="stat-row"><span>Weight lost</span><strong>{formatWeight(bodyProgress.weight.lost)}</strong></div>

                        <div className="stat-row"><span>Waist lost</span><strong>{formatMeasurement(bodyProgress.waist.lost)}</strong></div>

                        <div className="stat-row"><span>Target weight</span><strong>{formatWeight(bodyProgress.weight.target)}</strong></div>

                    </>

                ) : (

                    <EmptyState>No measurements recorded yet.</EmptyState>

                )}

                <Link to="/progress" className="text-primary-text">
                    View Progress
                </Link>

            </section>


            {/* Latest Workout Summary */}

            <section className="space-y-2 rounded-card bg-surface p-4">

                <h2 className="text-xl font-bold">
                    Latest Workout Summary
                </h2>

                {latestWorkoutSummary ? (

                    <>

                        <p>{latestWorkoutSummary.split}</p>

                        <div className="stat-row"><span>Duration</span><strong>{formatDuration(
                                latestWorkoutSummary.workoutDurationMinutes
                            )}</strong></div>

                        <div className="stat-row"><span>Completed sets</span><strong>{latestWorkoutSummary.totalCompletedSets}</strong></div>

                        <div className="stat-row"><span>Total reps</span><strong>{latestWorkoutSummary.totalReps}</strong></div>

                        <div className="stat-row"><span>Volume</span><strong>{formatNumber(
                                latestWorkoutSummary.totalVolume
                            )} kg</strong></div>

                        <div className="stat-row"><span>Cardio</span><strong>{formatDuration(
                                latestWorkoutSummary.totalCardioMinutes
                            )}</strong></div>

                        <Link
                            to={`/history/${latestWorkoutSummary.sessionId}`}
                            className="text-primary-text"
                        >
                            View Summary
                        </Link>

                    </>

                ) : (

                    <EmptyState>No completed workouts yet.</EmptyState>

                )}

            </section>


            {/* Recent Workouts */}

            <section className="space-y-3 rounded-card bg-surface p-4">

                <h2 className="text-xl font-bold">
                    Recent Workouts
                </h2>

                {recentWorkouts.length === 0 && (
                    <EmptyState>No recent workouts.</EmptyState>
                )}

                {recentWorkouts.map(workout => (

                    <Link
                        key={workout._id}
                        to={`/history/${workout._id}`}
                        className="block rounded-input bg-fill p-3"
                    >

                        <p className="font-semibold">
                            {workout.split}
                        </p>

                        <p>{formatDate(workout.startedAt)}</p>

                        <p>{workout.status}</p>

                    </Link>

                ))}

                <Link to="/history" className="text-primary-text">
                    View All Workouts
                </Link>

            </section>

        </div>

    );

}
