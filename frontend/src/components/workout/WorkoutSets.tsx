import { notify } from "../../utils/notify";
import { confirmAction } from "../../utils/confirm";
import type { FormEvent } from "react";

import { TrackingType } from "../../types/exercise.types";

import type {
    IWorkoutSessionExercise,
    IWorkoutSet,
    UpdateWorkoutSetInput,
} from "../../types/workoutSession.types";

import type { useWorkoutSession } from "../../hooks/useWorkoutSession";

interface WorkoutSetsProps {
    exercise: IWorkoutSessionExercise;
    exerciseIndex: number;
    workout: ReturnType<typeof useWorkoutSession>;
    onSetCompleted: () => void;
}

export default function WorkoutSets({ exercise, exerciseIndex, workout, onSetCompleted }: WorkoutSetsProps) {
    const disabled = workout.busy || workout.needsRefresh || exercise.skipped;

    // ==================== TRACKING TYPE ====================

    const requiresWeight = exercise.trackingType.includes("Weight"),
        requiresReps = exercise.trackingType.includes("Reps"),
        requiresDuration = exercise.trackingType.includes("Duration");
    const metrics: (
        | "distance"
        | "resistance"
        | "speed"
        | "incline"
        | "additionalWeight"
        | "assistanceWeight"
    )[] = [];
    if (exercise.trackingType === TrackingType.DISTANCE) metrics.push("distance");
    if (exercise.trackingType.includes("Resistance")) metrics.push("resistance");
    if (
        (exercise.exerciseType === "Cardio" ||
            exercise.trackingType === TrackingType.DISTANCE ||
            exercise.trackingType === TrackingType.RESISTANCE) &&
        requiresDuration
    ) {
        for (const v of ["speed", "incline", "distance", "resistance"] as const)
            if (!metrics.includes(v)) metrics.push(v);
    }
    if (
        exercise.exerciseType === "Calisthenics" ||
        (exercise.equipment === "Bodyweight" &&
            exercise.exerciseType !== "Mobility" &&
            exercise.exerciseType !== "Cardio")
    )
        metrics.push("additionalWeight", "assistanceWeight");
    // UPDATE SET ====================

    const handleSubmit = async (event: FormEvent<HTMLFormElement>, set: IWorkoutSet) => {
        event.preventDefault();

        if (disabled) return;

        const formData = new FormData(event.currentTarget);

        const submitter = (event.nativeEvent as SubmitEvent).submitter;

        const completing = submitter instanceof HTMLButtonElement && submitter.value === "complete";

        const data: UpdateWorkoutSetInput = {
            completed: completing || set.completed,
        };

        const fields = [
            "weight",
            "reps",
            "durationSeconds",
            ...metrics,
            "rpe",
            "rir",
            "actualRestSeconds",
        ] as const;

        for (const field of fields) {
            const value = formData.get(field);

            if (typeof value === "string" && value.trim() !== "") {
                data[field] = Number(value);
            }
        }

        if (!formData.get("notes") && set.notes) data.notes = "";
        for (const key of ["notes", "setType", "loadUnit"] as const) {
            const v = formData.get(key);
            if (v) data[key] = String(v);
        }
        for (const side of ["left", "right"] as const) {
            const v = formData.get(side);
            if (v) data[side] = requiresReps ? { reps: Number(v) } : { durationSeconds: Number(v) };
        }
        if (
            exercise.perSide &&
            (data.left || data.right) &&
            (data.reps != null || data.durationSeconds != null)
        ) {
            notify("Use either a combined value or separate sides.");
            return;
        }
        for (const field of fields) {
            if (formData.get(field) === "" && set[field] != null) Object.assign(data, { [field]: null });
        }
        for (const side of ["left", "right"] as const)
            if (formData.get(side) === "" && set[side]) Object.assign(data, { [side]: null });
        const updatedSession = await workout.updateWorkoutSet(exerciseIndex, set.setNumber, data);

        if (updatedSession) notify(completing ? "Set completed" : "Set saved");
        if (updatedSession && completing && !set.completed) {
            onSetCompleted();
        }
    };

    // ==================== UNDO COMPLETION ====================

    const handleUndo = async (setNumber: number) => {
        if (disabled) return;

        await workout.updateWorkoutSet(exerciseIndex, setNumber, { completed: false });
    };

    // ==================== REMOVE SET ====================

    const handleRemove = async (setNumber: number) => {
        if (disabled) return;

        if (!(await confirmAction("Remove this set?"))) return;

        await workout.removeWorkoutSet(exerciseIndex, setNumber);
    };

    // ==================== COMPONENT ====================

    return (
        <section className="space-y-3">
            <h4 className="eyebrow">Workout Sets</h4>

            {exercise.perSide && (
                <p className="text-sm text-text-secondary">Record repetitions or duration per side.</p>
            )}

            {exercise.sets.map((set) => (
                <form
                    key={set.setId || set.setNumber}
                    data-draft={`set-${exercise.exerciseId || exerciseIndex}-${exercise.exerciseSlug}-${set.setId || set.setNumber}`}
                    onSubmit={(event) => void handleSubmit(event, set)}
                    data-complete={set.completed}
                    className="set-editor"
                >
                    <div className="flex justify-between">
                        <span className="font-semibold">Set {set.setNumber}</span>

                        <span className={set.completed ? "text-success" : "text-text-secondary"}>
                            {set.completed ? "Completed" : set.status==="skipped" ? "Skipped" : "Pending"}
                        </span>
                    </div>

                    <div className="set-inputs">
                        {/* Weight */}

                        {requiresWeight && (
                            <label className="space-y-1">
                                <span>Weight</span>

                                <input
                                    name="weight"
                                    inputMode="decimal"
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
                                    inputMode="numeric"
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
                        {requiresWeight && (
                            <label>
                                Unit
                                <select
                                    disabled={disabled}
                                    name="loadUnit"
                                    defaultValue={set.loadUnit || "kg"}
                                >
                                    <option>kg</option>
                                    <option>lb</option>
                                </select>
                            </label>
                        )}
                    </div>

                    <div className="fields">
                        {metrics.map((k) => (
                            <label key={k}>
                                {
                                    {
                                        distance: "Distance (km)",
                                        speed: "Speed (km/h)",
                                        incline: "Incline (%)",
                                        resistance: "Resistance",
                                        additionalWeight: "Added kg",
                                        assistanceWeight: "Assistance kg",
                                    }[k]
                                }
                                <input
                                    disabled={disabled}
                                    name={k}
                                    type="number"
                                    step="any"
                                    defaultValue={set[k]}
                                />
                            </label>
                        ))}
                        <details>
                            <summary>
                                Set details · {set.setType || (set.isWarmup ? "warm-up" : "working")}
                            </summary>
                            <div className="fields">
                                <label>
                                    Set type
                                    <select
                                        name="setType"
                                        defaultValue={set.setType || (set.isWarmup ? "warm-up" : "working")}
                                    >
                                        {["warm-up", "working", "drop", "back-off", "failure"].map((v) => (
                                            <option key={v}>{v}</option>
                                        ))}
                                    </select>
                                </label>
                                {(["rpe", "rir", "actualRestSeconds"] as const).map((k) => (
                                    <label key={k}>
                                        {k === "actualRestSeconds" ? "Rest (seconds)" : k.toUpperCase()}
                                        <input type="number" name={k} step="any" defaultValue={set[k]} />
                                    </label>
                                ))}
                                {exercise.perSide &&
                                    (["left", "right"] as const).map((k) => (
                                        <label key={k}>
                                            {k} {requiresReps ? "reps" : "seconds"}
                                            <input
                                                type="number"
                                                name={k}
                                                defaultValue={
                                                    set[k]?.[requiresReps ? "reps" : "durationSeconds"]
                                                }
                                            />
                                        </label>
                                    ))}
                                <label>
                                    Set notes
                                    <input name="notes" defaultValue={set.notes} />
                                </label>
                                <button
                                    type="button"
                                    disabled={disabled || set.setNumber === 1}
                                    onClick={() =>
                                        workout.change("exercises/" + exerciseIndex + "/sets/reorder", {
                                            fromSetNumber: set.setNumber,
                                            toSetNumber: set.setNumber - 1,
                                        })
                                    }
                                >
                                    Move set up
                                </button>
                            </div>
                        </details>
                    </div>

                    <div className="flex flex-wrap gap-4">
                        <button type="submit" value="save" disabled={disabled}>
                            Save
                        </button>

                        {!set.completed && <button type="button" disabled={disabled}
                            onClick={()=>workout.updateWorkoutSet(exerciseIndex,set.setNumber,
                                {status:set.status==="skipped"?"pending":"skipped"})}>
                            {set.status==="skipped"?"Restore set":"Skip set"}
                        </button>}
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
