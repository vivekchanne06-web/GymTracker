import { validateCardio, cardioNumericMetrics } from "../../validators/cardio.validator.ts";
import { getExerciseBySlug } from "../exercise.service.ts";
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
    const single = correction.fields.length === 1;
    const previous:Record<string,unknown> = {};
    if (exerciseRef === undefined && setRef === undefined && single && "durationSeconds" in fields) {
        const value = fields.durationSeconds;
        if (value !== null && (typeof value !== "number" || !Number.isFinite(value) || value <= 0 ||
            !session.completedAt || value * 1000 > +session.completedAt - +session.startedAt))
            throw new Error("Invalid corrected workout duration");
        previous.durationSeconds = session.correctedDurationSeconds ?? null;
        session.correctedDurationSeconds = value ?? undefined;
    } else if (exerciseRef === undefined && setRef === undefined && single && "cardio" in fields) {
        const patch=fields.cardio as Record<string,unknown>;
        if(!patch || !Number.isSafeInteger(patch.index) || Object.keys(patch).length<2 ||
            Object.keys(patch).some(k=>!["index","type","intensity","durationMinutes","calorieSource",...cardioNumericMetrics].includes(k)))
            throw new Error("Invalid cardio correction");
        const index=Number(patch.index);
        const old=session.toObject().cardio[index];
        if(!old) throw new Error("Cardio session not found");
        const {index:_,...changes}=patch;
        const next={...old,...changes};
        validateCardio(next);
        previous.cardio={index,...old};
        session.cardio[index]=next;
        session.markModified("cardio");
    } else if (exerciseRef !== undefined && setRef === undefined && single && "exerciseSlug" in fields) {
        if ((typeof exerciseRef!=="string" && typeof exerciseRef!=="number") ||
            typeof fields.exerciseSlug!=="string" || !/^[a-z0-9-]{1,120}$/.test(fields.exerciseSlug))
            throw new Error("Invalid exercise correction");
        const index=getSessionExerciseIndex(session.exercises,exerciseRef);
        const exercise=session.exercises[index];
        const target=await getExerciseBySlug(userId,fields.exerciseSlug,true);
        if (!target) throw new Error("Exercise not found");
        if (target.trackingType!==exercise.trackingType || Boolean(target.perSide)!==exercise.perSide ||
            target.equipment!==exercise.equipment || target.exerciseType!==exercise.exerciseType ||
            session.feedback?.discomfort?.some(d=>d.exerciseSlug===exercise.exerciseSlug))
            throw new Error("Invalid incompatible exercise correction");
        const {sets:_,...old}=session.toObject().exercises[index];
        previous.exercise={index,...old};
        Object.assign(exercise,{exerciseSlug:target.slug,exerciseName:target.name,primaryMuscles:target.primaryMuscles,
            secondaryMuscles:target.secondaryMuscles,equipmentContextId:undefined});
        session.markModified("exercises");
    } else if (exerciseRef === undefined && setRef === undefined) {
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
    if (Object.keys(previous).length) {
        session.corrections=[...(session.corrections ?? []).slice(-19),{...correction,previous}];
    }
    await session.save();
    return session.toObject();
}
