import { notify } from "../../utils/notify";
import { confirmAction } from "../../utils/confirm";
import type { FormEvent } from "react";

import { TrackingType } from "../../types/exercise.types";

import type {
    IWorkoutSessionExercise,
    IWorkoutSet,
    UpdateWorkoutSetInput
} from "../../types/workoutSession.types";

import type {
    useWorkoutSession
} from "../../hooks/useWorkoutSession";


interface WorkoutSetsProps {
    exercise: IWorkoutSessionExercise;
    exerciseIndex: number;
    workout: ReturnType<typeof useWorkoutSession>;
    onSetCompleted: () => void;
}


export default function WorkoutSets({
    exercise,
    exerciseIndex,
    workout,
    onSetCompleted
}: WorkoutSetsProps) {

    const disabled =
        workout.busy ||
        workout.needsRefresh ||
        exercise.skipped;


    // ==================== TRACKING TYPE ====================

    const requiresWeight =
        exercise.trackingType === TrackingType.WEIGHT_REPS ||
        exercise.trackingType === TrackingType.WEIGHT_DURATION;

    const requiresReps =
        exercise.trackingType === TrackingType.WEIGHT_REPS ||
        exercise.trackingType === TrackingType.REPS;

    const requiresDuration =
        exercise.trackingType === TrackingType.DURATION ||
        exercise.trackingType === TrackingType.WEIGHT_DURATION;


    // ==================== UPDATE SET ====================

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>,
        set: IWorkoutSet
    ) => {

        event.preventDefault();

        if (disabled) return;

        const formData = new FormData(event.currentTarget);

        const submitter =
            (event.nativeEvent as SubmitEvent).submitter;

        const completing =
            submitter instanceof HTMLButtonElement &&
            submitter.value === "complete";

        const data: UpdateWorkoutSetInput = {
            completed: completing || set.completed
        };


        const fields = [
            "weight",
            "reps",
            "durationSeconds"
        ] as const;

        for (const field of fields) {

            const value = formData.get(field);

            if (
                typeof value === "string" &&
                value.trim() !== ""
            ) {

                data[field] = Number(value);

            }

        }


        const updatedSession = await workout.updateWorkoutSet(
            exerciseIndex,
            set.setNumber,
            data
        );

        if (updatedSession) notify(completing ? "Set completed" : "Set saved");
        if (updatedSession && completing && !set.completed) {

            onSetCompleted();

        }

    };


    // ==================== UNDO COMPLETION ====================

    const handleUndo = async (setNumber: number) => {

        if (disabled) return;

        await workout.updateWorkoutSet(
            exerciseIndex,
            setNumber,
            { completed: false }
        );

    };


    // ==================== REMOVE SET ====================

    const handleRemove = async (setNumber: number) => {

        if (disabled) return;

        if (!(await confirmAction("Remove this set?"))) return;

        await workout.removeWorkoutSet(
            exerciseIndex,
            setNumber
        );

    };


    // ==================== COMPONENT ====================

    return (

        <section className="space-y-3">

            <h4 className="eyebrow">
                Workout Sets
            </h4>


            {exercise.perSide && (

                <p className="text-sm text-text-secondary">
                    Record repetitions or duration per side.
                </p>

            )}


            {exercise.sets.map(set => (

                <form
                    key={set.setNumber}
                    data-draft={`set-${exerciseIndex}-${exercise.exerciseSlug}-${set.setNumber}`}
                    onSubmit={event => void handleSubmit(event, set)}
                    data-complete={set.completed} className="set-editor"
                >

                    <div className="flex justify-between">

                        <span className="font-semibold">
                            Set {set.setNumber}
                        </span>

                        <span className={
                            set.completed
                                ? "text-success"
                                : "text-text-secondary"
                        }>
                            {set.completed ? "Completed" : "Pending"}
                        </span>

                    </div>


                    <div className="flex flex-wrap gap-3">

                        {/* Weight */}

                        {requiresWeight && (

                            <label className="space-y-1">

                                <span>Weight (kg)</span>

                                <input
                                    name="weight"
                                    type="number"
                                    min={0}
                                    step="any"
                                    defaultValue={set.weight ?? ""}
                                    disabled={disabled}
                                    placeholder="0"
                                    className="block w-28 rounded-input border border-border bg-surface p-2"
                                />

                            </label>

                        )}


                        {/* Repetitions */}

                        {requiresReps && (

                            <label className="space-y-1">

                                <span>Reps</span>

                                <input
                                    name="reps"
                                    type="number"
                                    min={0}
                                    step={1}
                                    defaultValue={set.reps ?? ""}
                                    disabled={disabled}
                                    placeholder="0"
                                    className="block w-28 rounded-input border border-border bg-surface p-2"
                                />

                            </label>

                        )}


                        {/* Duration */}

                        {requiresDuration && (

                            <label className="space-y-1">

                                <span>Seconds</span>

                                <input
                                    name="durationSeconds"
                                    type="number"
                                    min={0}
                                    step="any"
                                    defaultValue={set.durationSeconds ?? ""}
                                    disabled={disabled}
                                    placeholder="0"
                                    className="block w-28 rounded-input border border-border bg-surface p-2"
                                />

                            </label>

                        )}

                    </div>


                    {/* Set actions */}

                    <div className="flex flex-wrap gap-4">

                        <button
                            type="submit"
                            value="save"
                            disabled={disabled}
                        >
                            Save
                        </button>


                        {!set.completed ? (

                            <button
                                type="submit"
                                value="complete"
                                disabled={disabled}
                                className="text-success"
                            >
                                Complete Set
                            </button>

                        ) : (

                            <button
                                type="button"
                                onClick={() => void handleUndo(set.setNumber)}
                                disabled={disabled}
                                className="text-warning"
                            >
                                Undo Completion
                            </button>

                        )}


                        <button
                            type="button"
                            onClick={() => void handleRemove(set.setNumber)}
                            disabled={disabled}
                            className="text-danger"
                        >
                            Remove
                        </button>

                    </div>

                </form>

            ))}


            {/* Add set */}

            <button
                onClick={() => void workout.addWorkoutSet(exerciseIndex)}
                disabled={disabled || exercise.sets.length >= 30}
                className="rounded-button bg-fill px-4 py-2"
            >
                + Add Set
            </button>

        </section>

    );

}
