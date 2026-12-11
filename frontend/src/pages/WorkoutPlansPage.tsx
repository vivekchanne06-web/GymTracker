import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link } from "react-router-dom";

import { useWorkoutPlans } from "../hooks/useWorkoutPlans";
import { useExercises } from "../hooks/useExercises";


export default function WorkoutPlansPage() {

    const {
        plans,
        nextPlan,
        loading,
        error,
        refresh
    } = useWorkoutPlans();

    const exerciseLibrary = useExercises();

    const exerciseMap = new Map(
        exerciseLibrary.exercises.map(exercise => [
            exercise.slug,
            exercise
        ])
    );


    return (

        <div className="space-y-6">

            <header className="space-y-2">

                <h1 className="text-2xl font-bold">
                    Workout Plans
                </h1>

                <button
                    onClick={() => {
                        refresh();
                        exerciseLibrary.refresh();
                    }}
                    disabled={loading || exerciseLibrary.loading}
                >
                    Refresh Plans
                </button>

            </header>


            {loading && <LoadingState>Loading workout plans…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}

            {exerciseLibrary.error && (
                <p role="alert" className="text-danger">{exerciseLibrary.error}</p>
            )}


            {!loading && !error && (

                <>

                    {/* Upcoming workout */}

                    {nextPlan && (

                        <section className="space-y-2 rounded-card border border-primary bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Upcoming Workout
                            </h2>

                            <p>Day {nextPlan.day}</p>

                            <p>{nextPlan.name}</p>

                            {nextPlan.split !== nextPlan.name && <p>{nextPlan.split}</p>}

                            <p>
                                Exercise slots: {nextPlan.exercises.length}
                            </p>

                            <Link to="/" className="text-primary-text">
                                Go to Dashboard
                            </Link>

                        </section>

                    )}


                    {/* All workout plans */}

                    {plans.map(plan => (

                        <details open={nextPlan?._id === plan._id}
                            key={plan._id}
                            className="space-y-4 rounded-card border border-border bg-surface p-4"
                        >

                            <summary className="plan-heading">

                                <h2 className="text-xl font-bold">
                                    Day {plan.day}: {plan.name}
                                </h2>

                                {plan.split !== plan.name && <p>{plan.split}</p>}

                                {nextPlan?._id === plan._id && (
                                    <p className="text-primary-text">
                                        Up Next
                                    </p>
                                )}

                            </summary>


                            {/* Exercise slots */}

                            {plan.exercises.map((slot, index) => (

                                <article
                                    key={index}
                                    className="space-y-3 rounded-input bg-fill p-3"
                                >

                                    <h3 className="font-semibold">
                                        {index + 1}. {slot.name}
                                    </h3>

                                    <p>Sets: {slot.sets}</p>

                                    {slot.options.map((option, optionIndex) => (

                                        <div
                                            key={option.exerciseSlug}
                                            className="space-y-1 border-t border-border py-3"
                                        >

                                            <Link
                                                to={`/exercises/${encodeURIComponent(option.exerciseSlug)}`}
                                                className="font-semibold text-primary-text"
                                            >
                                                {exerciseMap.get(
                                                    option.exerciseSlug
                                                )?.name ?? option.exerciseSlug.replaceAll("-", " ")}
                                            </Link>

                                            <p>
                                                {optionIndex === 0
                                                    ? "Default Exercise"
                                                    : "Alternative"}
                                            </p>

                                            {option.minReps !== undefined && (

                                                <p>
                                                    Reps: {option.minReps}
                                                    {" - "}
                                                    {option.maxReps ?? option.minReps}
                                                </p>

                                            )}

                                            {option.minDuration !== undefined && (

                                                <p>
                                                    Duration: {option.minDuration}
                                                    {" - "}
                                                    {option.maxDuration ?? option.minDuration}s
                                                </p>

                                            )}

                                            <p>
                                                Rest: {option.restSeconds}s
                                            </p>

                                            {option.perSide && (
                                                <p>Perform per side</p>
                                            )}

                                        </div>

                                    ))}

                                </article>

                            ))}


                            {/* Cardio options */}

                            {plan.cardio && (

                                <section className="space-y-3">

                                    <h3 className="font-bold">
                                        Cardio Options
                                    </h3>

                                    {plan.cardio.options.map((option, index) => (

                                        <div
                                            key={index}
                                            className="space-y-1 rounded-input bg-fill p-3"
                                        >

                                            <p className="font-semibold">
                                                {option.type}
                                            </p>

                                            <p>Intensity: {option.intensity}</p>

                                            {option.durationMinutes !== undefined && (
                                                <p>Duration: {option.durationMinutes} min</p>
                                            )}

                                            {option.speed !== undefined && (
                                                <p>Speed: {option.speed} km/h</p>
                                            )}

                                            {option.incline !== undefined && (
                                                <p>Incline: {option.incline}%</p>
                                            )}

                                            {option.resistance !== undefined && (
                                                <p>Resistance: {option.resistance}</p>
                                            )}

                                        </div>

                                    ))}

                                </section>

                            )}

                        </details>

                    ))}

                    {plans.length === 0 && (
                        <EmptyState>No workout plans found.</EmptyState>
                    )}

                </>

            )}

        </div>

    );

}
