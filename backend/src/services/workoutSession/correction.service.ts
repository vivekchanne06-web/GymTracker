import { WorkoutSetStatus, WorkoutStatus } from "../../types/workoutSession.types.ts";
import { assertWorkoutVersion, getOwnedSession, getSessionExerciseIndex } from "./session.helpers.ts";
import { applySetUpdate, findSetIndex } from "./set.service.ts";

export async function correctWorkoutRecord(
    userId: string, sessionId: string, version: number, exerciseRef: unknown, setRef: unknown, input: unknown
) {
    const session = await getOwnedSession(userId, sessionId);
    if (session.status !== WorkoutStatus.COMPLETED && session.status !== WorkoutStatus.PARTIAL) {
        throw new Error("Workout is not completed");
    }
    assertWorkoutVersion(session, version);
    if (!input || typeof input !== "object" || Array.isArray(input) || !Object.keys(input).length) {
        throw new Error("Invalid workout correction fields");
    }
    const fields = input as Record<string, unknown>;
    const correction = { at: new Date(), version, fields: Object.keys(fields) };
    if (exerciseRef === undefined && setRef === undefined) {
        const { notes } = fields;
        if (correction.fields.length !== 1 || (notes !== null && (typeof notes !== "string" || notes.length > 2000))) {
            throw new Error("Invalid workout notes correction");
        }
        const previous = { notes: session.notes };
        session.notes = notes?.trim() || undefined;
        session.corrections = [...(session.corrections ?? []).slice(-19), { ...correction, previous }];
    } else {
        if ((typeof exerciseRef !== "number" && typeof exerciseRef !== "string") ||
            (typeof setRef !== "number" && typeof setRef !== "string") ||
            correction.fields.some(field => field === "completed" || field === "status")) {
            throw new Error("Invalid set correction");
        }
        const exerciseIndex = getSessionExerciseIndex(session.exercises, exerciseRef);
        const exercise = session.exercises[exerciseIndex]!;
        const setIndex = findSetIndex(exercise.sets, String(setRef));
        const set = exercise.sets[setIndex]!;
        if (!set.completed && set.status !== WorkoutSetStatus.INCOMPLETE) {
            throw new Error("Invalid correction to a set without recorded performance");
        }
        const original = session.toObject().exercises[exerciseIndex]!.sets[setIndex]!;
        await applySetUpdate(userId, exercise, set, fields);
        const previous = Object.fromEntries(correction.fields.map(field => [
            field, original[field as keyof typeof original] ?? null
        ]));
        session.corrections = [...(session.corrections ?? []).slice(-19), {
            ...correction, exerciseIndex, setId: set.setId, setNumber: set.setNumber, previous
        }];
        session.markModified("exercises");
    }
    await session.save();
    return session.toObject();
}
