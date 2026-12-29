import { owner, remember, storageError, readDraft, saveDraft } from "../../offline/store";
import { Muscles } from "../../features/Body";
import { Picker } from "../../pages/ExercisesPage";
import { useRead } from "../../api/client";
import { Facts, State } from "../ui/Kit";
function Previous({ slug }: { slug: string }) {
    const [open, toggle] = useState(false);
    const q = useRead<unknown>(open ? "/exercises/" + slug + "/previous?workingOnly=true" : null);
    return (
        <details onToggle={(e) => toggle(e.currentTarget.open)}>
            <summary>Previous working sets</summary>
            <State query={q}>{q.data ? <Facts value={q.data} /> : <p>No previous working sets</p>}</State>
        </details>
    );
}
import { confirmAction } from "../../utils/confirm";
import { extraExerciseDraftKey, readExtraExercise } from "../../utils/workoutDraft";
import { useEffect, useState } from "react";

import { useExercises } from "../../hooks/useExercises";
import { useWorkoutPlans } from "../../hooks/useWorkoutPlans";

import WorkoutSets from "./WorkoutSets";

import type { useWorkoutSession } from "../../hooks/useWorkoutSession";

import type { IWorkoutSession } from "../../types/workoutSession.types";

interface WorkoutExercisesProps {
    session: IWorkoutSession;
    workout: ReturnType<typeof useWorkoutSession>;
    onSetCompleted: (restSeconds: number) => void;
}

export default function WorkoutExercises({ session, workout, onSetCompleted }: WorkoutExercisesProps) {
    // ==================== HOOKS ====================

    const exerciseLibrary = useExercises();

    const workoutPlans = useWorkoutPlans();

    // ==================== STATE ====================

    const [extra, setExtra] = useState(() => {
        try {
            return readExtraExercise(readDraft(extraExerciseDraftKey), session._id);
        } catch {
            return readExtraExercise(null, session._id);
        }
    });
    const { selectedSlug, sets, perSide } = extra;
    useEffect(() => {
        try {
            saveDraft(session._id,extraExerciseDraftKey,selectedSlug || sets!==3 || perSide ? JSON.stringify({sessionId:session._id,...extra}):null);
            if (selectedSlug || sets !== 3 || perSide) {
                sessionStorage.setItem(
                    extraExerciseDraftKey,
                    JSON.stringify({ sessionId: session._id, ...extra }),
                );
            } else {
                sessionStorage.removeItem(extraExerciseDraftKey);
            }
        } catch {
            /* The form remains usable without storage. */
        }
    }, [extra, selectedSlug, sets, perSide, session._id]);

    // ==================== DERIVED DATA ====================

    const disabled = workout.busy || workout.needsRefresh;

    const [picker, pick] = useState<number>();
    const currentPlan =
        session.planSnapshot?.day ?? workoutPlans.plans.find((plan) => plan._id === session.workoutPlanId);

    const exerciseMap = new Map(exerciseLibrary.exercises.map((exercise) => [exercise.slug, exercise]));

    // ==================== ADD EXERCISE ====================

    const handleAddExercise = async () => {
        if (disabled || !selectedSlug || !Number.isInteger(sets) || sets < 1 || sets > 30) {
            return;
        }

        const updatedSession = await workout.addExercise({
            exerciseSlug: selectedSlug,
            sets,
            perSide,
        });

        if (updatedSession) {
            setExtra({ selectedSlug: "", sets: 3, perSide: false });
        }
    };

    // ==================== REMOVE EXERCISE ====================

    const handleRemoveExercise = async (exerciseIndex: number) => {
        if (disabled) return;

        if (!(await confirmAction("Remove this exercise?"))) return;

        await workout.removeExercise(exerciseIndex);
    };

    // ==================== PAGE ====================

    return (
        <section className="space-y-5">
            <h2 className="text-xl font-bold">Workout Exercises</h2>

            <button onClick={() => pick(-1)}>Browse Exercise Library</button>
            {picker !== undefined && (
                <Picker
                    alternatives={session.exercises[picker]?.exerciseSlug}
                    close={() => pick(undefined)}
                    select={async (e) => {
                        await remember(owner,"/exercises/"+e.slug,{data:e}).catch(storageError);
                        const done =
                            picker < 0
                                ? await workout.addExercise({ exerciseSlug: e.slug, sets: 1 })
                                : await workout.replaceExercise(picker, {
                                      newExerciseSlug: e.slug,
                                      substitution: true,
                                  });
                        pick(undefined);
                        if (!done) return;
                    }}
                />
            )}

            {exerciseLibrary.error && (
                <div className="space-y-2">
                    <p className="text-danger">{exerciseLibrary.error}</p>

                    <button onClick={exerciseLibrary.refresh}>Reload Exercise Library</button>
                </div>
            )}

            {/* Workout plan errors */}

            {workoutPlans.error && (
                <div className="space-y-2">
                    <p className="text-danger">{workoutPlans.error}</p>

                    <button onClick={workoutPlans.refresh}>Reload Workout Plans</button>
                </div>
            )}

            {/* Current exercises */}

            {session.exercises.map((exercise, exerciseIndex) => {
                const details = exerciseMap.get(exercise.exerciseSlug);

                const slot =
                    exercise.plannedSlotIndex != null && session.planSnapshot
                        ? session.planSnapshot.day.exercises[exercise.plannedSlotIndex]
                        : currentPlan?.exercises.find((item) => item.name === exercise.slotName);

                // Get selected exercise configuration

                const selectedOption = slot?.options.find(
                    (option) => option.exerciseSlug === exercise.exerciseSlug,
                );

                // Default rest duration for extra exercises

                const restSeconds = exercise.plannedRestSeconds ?? selectedOption?.restSeconds ?? 60;

                const alternatives =
                    slot?.options.filter((option) => option.exerciseSlug !== exercise.exerciseSlug) ?? [];

                const completedSets = exercise.sets.filter((set) => set.completed).length;

                const hasUnfinishedSets = exercise.sets.some((set) => !set.completed);

                const canRemove = !exercise.slotName && completedSets === 0;

                return (
                    <details
                        open={exerciseIndex === 0}
                        key={(exercise.exerciseId || exerciseIndex) + "-" + exercise.exerciseSlug}
                        className="exercise-log space-y-3 rounded-card border border-border bg-surface p-4"
                    >
                        <summary className="exercise-heading">
                            {exercise.primaryMuscles?.length ? (
                                <Muscles size={44} names={exercise.primaryMuscles} />
                            ) : (
                                <span className="exercise-number">{exerciseIndex + 1}</span>
                            )}
                            <div>
                                <p className="eyebrow">
                                    {exercise.primaryMuscles?.join(", ") ||
                                        exercise.slotName ||
                                        "Extra exercise"}
                                </p>
                                <h3>
                                    {exercise.exerciseName ??
                                        details?.name ??
                                        exercise.exerciseSlug.replaceAll("-", " ")}
                                </h3>
                            </div>
                            <span className="set-count">
                                {completedSets}/{exercise.sets.length}
                            </span>
                        </summary>
                        <p>
                            {exercise.trackingType}
                            {exercise.perSide && " · Per side"} · {completedSets}/{exercise.sets.length} sets
                            · {restSeconds}s rest
                        </p>
                        {selectedOption?.minReps !== undefined && (
                            <p>
                                Target {selectedOption.minReps}–
                                {selectedOption.maxReps ?? selectedOption.minReps} reps
                            </p>
                        )}
                        {selectedOption?.minDuration !== undefined && (
                            <p>
                                Target {selectedOption.minDuration}–
                                {selectedOption.maxDuration ?? selectedOption.minDuration}s
                            </p>
                        )}
                        {exercise.skipped && <p className="text-warning">Exercise skipped</p>}

                        <details className="exercise-options">
                            <summary>Exercise options</summary>
                            <p>
                                {exercise.primaryMuscles?.join(", ")} · {exercise.equipment}
                            </p>
                            <Previous slug={exercise.exerciseSlug} />
                            <button onClick={() => pick(exerciseIndex)}>Substitute exercise</button>
                            <form data-draft={"notes-"+(exercise.exerciseId ?? exerciseIndex)}
                                className="fields"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    workout.change("exercises/" + exerciseIndex + "/notes", {
                                        notes: new FormData(e.currentTarget).get("notes") || null,
                                    });
                                }}
                            >
                                <label>
                                    Exercise notes
                                    <input name="notes" defaultValue={exercise.notes} />
                                </label>
                                <button>Save notes</button>
                            </form>

                            <div className="flex flex-wrap gap-3">
                                <button
                                    disabled={disabled || exerciseIndex === 0}
                                    onClick={() =>
                                        void workout.reorderExercises({
                                            fromIndex: exerciseIndex,
                                            toIndex: exerciseIndex - 1,
                                        })
                                    }
                                >
                                    Move Up
                                </button>

                                <button
                                    disabled={disabled || exerciseIndex === session.exercises.length - 1}
                                    onClick={() =>
                                        void workout.reorderExercises({
                                            fromIndex: exerciseIndex,
                                            toIndex: exerciseIndex + 1,
                                        })
                                    }
                                >
                                    Move Down
                                </button>
                            </div>

                            {/* Replace exercise */}

                            {alternatives.length > 0 && hasUnfinishedSets && !exercise.skipped && (
                                <select
                                    aria-label="Alternative exercise"
                                    value=""
                                    disabled={disabled}
                                    onChange={(event) => {
                                        const newExerciseSlug = event.target.value;

                                        if (!newExerciseSlug) return;

                                        void workout.replaceExercise(exerciseIndex, { newExerciseSlug });
                                    }}
                                    className="w-full rounded-input border border-border bg-background p-3"
                                >
                                    <option value="">Replace Exercise</option>

                                    {alternatives.map((option) => (
                                        <option key={option.exerciseSlug} value={option.exerciseSlug}>
                                            {exerciseMap.get(option.exerciseSlug)?.name ??
                                                option.exerciseSlug}
                                        </option>
                                    ))}
                                </select>
                            )}

                            {/* Exercise actions */}

                            <div className="flex flex-wrap gap-4">
                                {exercise.skipped ? (
                                    <button
                                        disabled={disabled}
                                        onClick={() => void workout.unskipExercise(exerciseIndex)}
                                        className="text-success"
                                    >
                                        Restore Exercise
                                    </button>
                                ) : (
                                    <button
                                        disabled={disabled}
                                        onClick={() => void workout.skipExercise(exerciseIndex)}
                                        className="text-warning"
                                    >
                                        Skip Exercise
                                    </button>
                                )}

                                {canRemove && (
                                    <button
                                        disabled={disabled}
                                        onClick={() => void handleRemoveExercise(exerciseIndex)}
                                        className="text-danger"
                                    >
                                        Remove Exercise
                                    </button>
                                )}
                            </div>
                        </details>
                        {/* Workout set management */}

                        <WorkoutSets
                            key={exercise.sets.length}
                            exercise={exercise}
                            exerciseIndex={exerciseIndex}
                            workout={workout}
                            onSetCompleted={() => onSetCompleted(restSeconds)}
                        />
                    </details>
                );
            })}

            {/* Add extra exercise */}

            <section className="space-y-4 rounded-card border border-border bg-surface p-4">
                <h3 className="text-lg font-bold">Add Extra Exercise</h3>

                <select
                    aria-label="Extra exercise"
                    value={selectedSlug}
                    onChange={(event) => setExtra({ ...extra, selectedSlug: event.target.value })}
                    disabled={disabled || exerciseLibrary.loading}
                    className="w-full rounded-input border border-border bg-background p-3"
                >
                    <option value="">Select Exercise</option>

                    {exerciseLibrary.exercises.map((exercise) => (
                        <option key={exercise._id} value={exercise.slug}>
                            {exercise.name}
                        </option>
                    ))}
                </select>

                {/* Number of sets */}

                <label className="block space-y-2">
                    <span>Number of sets</span>

                    <input
                        type="number"
                        min={1}
                        max={30}
                        step={1}
                        value={sets}
                        onChange={(event) => setExtra({ ...extra, sets: Number(event.target.value) })}
                        disabled={disabled}
                        className="block rounded-input border border-border bg-background p-3"
                    />
                </label>

                {/* Unilateral exercise */}

                <label className="flex items-center gap-2">
                    <input
                        type="checkbox"
                        checked={perSide}
                        onChange={(event) => setExtra({ ...extra, perSide: event.target.checked })}
                        disabled={disabled}
                    />
                    Perform per side
                </label>

                {/* Add exercise button */}

                <button
                    onClick={() => void handleAddExercise()}
                    disabled={
                        disabled ||
                        exerciseLibrary.loading ||
                        !selectedSlug ||
                        !Number.isInteger(sets) ||
                        sets < 1 ||
                        sets > 30
                    }
                    className="rounded-button bg-primary px-5 py-3 text-primary-foreground"
                >
                    Add Exercise
                </button>
            </section>
        </section>
    );
}
