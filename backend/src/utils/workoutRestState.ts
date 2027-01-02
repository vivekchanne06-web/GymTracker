import type { IWorkoutSession } from "../types/workoutSession.types.ts";

export function getWorkoutRestState(session: Pick<IWorkoutSession, "exercises" | "planSnapshot">) {
    let latest: {
        exerciseIndex: number; setNumber: number; completedAt: Date; plannedRestSeconds?: number;
        exerciseId?: IWorkoutSession["exercises"][number]["exerciseId"];
        setId?: IWorkoutSession["exercises"][number]["sets"][number]["setId"];
    } | undefined;
    session.exercises.forEach((exercise, exerciseIndex) => {
        const slots = session.planSnapshot?.day.exercises;
        const slot = exercise.plannedSlotIndex === undefined
            ? slots?.find(item => item.name === exercise.slotName)
            : slots?.[exercise.plannedSlotIndex];
        const plannedRestSeconds = exercise.plannedRestSeconds ??
            slot?.options.find(option => option.exerciseSlug === exercise.exerciseSlug)?.restSeconds;
        for (const set of exercise.sets) {
            if (set.completed && set.completedAt && (!latest || set.completedAt >= latest.completedAt)) {
                latest = {
                    exerciseIndex, setNumber: set.setNumber, completedAt: set.completedAt,
                    exerciseId: exercise.exerciseId, setId: set.setId, plannedRestSeconds
                };
            }
        }
    });
    if (!latest || latest.plannedRestSeconds === undefined) return null;
    return {
        ...latest,
        endsAt: new Date(latest.completedAt.getTime() + latest.plannedRestSeconds * 1000)
    };
}
