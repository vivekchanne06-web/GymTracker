import { createHash } from "node:crypto";
import { Error as MongooseError, isObjectIdOrHexString, Types } from "mongoose";
import type { IWorkoutSessionExercise, IWorkoutSet } from "../../types/workoutSession.types.ts";
import { updateWorkoutSetFields } from "../../validators/workoutSet.validator.ts";
import { getExerciseBySlug } from "../exercise.service.ts";
import {
    assertWorkoutVersion,
    createWorkoutSet,
    getEditableSession,
    getOwnedSession,
    getSessionExercise,
    MAX_SETS_PER_EXERCISE
} from "./session.helpers.ts";

async function getExerciseForSetMutation(
    userId: string, sessionId: string, exerciseIndex: string, expectedVersion?: number
) {
    const session = await getEditableSession(userId, sessionId);
    assertWorkoutVersion(session, expectedVersion);
    return { session, exercise: getSessionExercise(session.exercises, exerciseIndex) };
}

export function findSetIndex(sets: IWorkoutSet[], reference: string) {
    const index = isObjectIdOrHexString(reference)
        ? sets.findIndex(set => set.setId?.equals(reference))
        : sets.findIndex(set => set.setNumber === Number(reference));
    if (index === -1) throw new Error("Set not found");
    return index;
}

function renumberSets(sets: IWorkoutSet[]) {
    sets.forEach((set, index) => {
        set.setId ??= new Types.ObjectId();
        set.setNumber = index + 1;
    });
}

export async function applySetUpdate(
    userId: string, exercise: IWorkoutSessionExercise, set: IWorkoutSet, fields: Record<string, unknown>
) {
    // Older sessions may only have a tracking type. Keep that type authoritative.
    const catalog = exercise.exerciseType && exercise.equipment
        ? null
        : await getExerciseBySlug(userId, exercise.exerciseSlug, true);
    updateWorkoutSetFields(set, {
        trackingType: exercise.trackingType,
        exerciseType: exercise.exerciseType ?? catalog?.exerciseType,
        equipment: exercise.equipment ?? catalog?.equipment,
        perSide: exercise.perSide
    }, fields);
}

async function saveSets(session: Awaited<ReturnType<typeof getEditableSession>>) {
    session.markModified("exercises");
    await session.save();
    return session.toObject();
}

export async function updateWorkoutSet(
    userId: string, sessionId: string, exerciseIndex: string, reference: string,
    fields: Record<string, unknown>, expectedVersion?: number
) {
    const { session, exercise } = await getExerciseForSetMutation(userId, sessionId, exerciseIndex, expectedVersion);
    const set = exercise.sets[findSetIndex(exercise.sets, reference)]!;
    await applySetUpdate(userId, exercise, set, fields);
    set.setId ??= new Types.ObjectId();
    return saveSets(session);
}

function setRequestSignature(reference: string, fields: Record<string, unknown>) {
    try {
        const canonical = JSON.stringify([reference, fields], (_key, value: unknown) =>
            value && typeof value === "object" && !Array.isArray(value)
                ? Object.fromEntries(Object.keys(value).sort().map(key => [key, (value as Record<string, unknown>)[key]]))
                : value
        );
        return createHash("sha256").update(canonical).digest("hex");
    } catch {
        throw new Error("Invalid workout set data");
    }
}

function replaySetRequest(
    session: Awaited<ReturnType<typeof getOwnedSession>>, key: string, signature: string
) {
    const existing = session.setRequests?.find(request => request.key === key);
    if (!existing) return undefined;
    if (existing.signature !== signature) throw new Error("Workout set request key was reused with different options");
    const { setRequests: _, ...data } = session.toObject();
    return data;
}

export async function addWorkoutSet(
    userId: string, sessionId: string, exerciseIndex: string,
    fields: Record<string, unknown>, expectedVersion?: number, key?: string
) {
    const signature = key ? setRequestSignature(exerciseIndex, fields) : undefined;
    if (key && signature) {
        const previous = replaySetRequest(await getOwnedSession(userId, sessionId, true), key, signature);
        if (previous) return previous;
    }

    const session = await getEditableSession(userId, sessionId, Boolean(key));
    const exercise = getSessionExercise(session.exercises, exerciseIndex);
    if (key && signature) {
        const previous = replaySetRequest(session, key, signature);
        if (previous) return previous;
        if ((session.setRequests?.length ?? 0) >= 512) throw new Error("Workout set request limit reached");
    }
    assertWorkoutVersion(session, expectedVersion);
    if (exercise.sets.length >= MAX_SETS_PER_EXERCISE) {
        throw new Error(`Invalid set count. Maximum ${MAX_SETS_PER_EXERCISE} sets allowed`);
    }

    const set = createWorkoutSet(exercise.sets.length + 1);
    if (Object.keys(fields).length) await applySetUpdate(userId, exercise, set, fields);

    exercise.sets.push(set);
    if (key && signature) {
        session.setRequests ??= [];
        session.setRequests.push({ key, signature });
    }
    try {
        const { setRequests: _, ...data } = await saveSets(session);
        return data;
    } catch (error) {
        if (key && signature && error instanceof MongooseError.VersionError) {
            const previous = replaySetRequest(await getOwnedSession(userId, sessionId, true), key, signature);
            if (previous) return previous;
        }
        throw error;
    }
}

export async function removeWorkoutSet(
    userId: string, sessionId: string, exerciseIndex: string, reference: string, expectedVersion?: number
) {
    const { session, exercise } = await getExerciseForSetMutation(userId, sessionId, exerciseIndex, expectedVersion);
    exercise.sets.splice(findSetIndex(exercise.sets, reference), 1);
    renumberSets(exercise.sets);
    return saveSets(session);
}

export async function reorderWorkoutSets(
    userId: string, sessionId: string, exerciseIndex: string,
    fromSetNumber: number, toSetNumber: number, expectedVersion: number
) {
    const { session, exercise } = await getExerciseForSetMutation(userId, sessionId, exerciseIndex, expectedVersion);
    const fromIndex = findSetIndex(exercise.sets, String(fromSetNumber));
    const toIndex = findSetIndex(exercise.sets, String(toSetNumber));
    if (fromIndex === toIndex) return session.toObject();

    const [set] = exercise.sets.splice(fromIndex, 1);
    exercise.sets.splice(toIndex, 0, set!);
    renumberSets(exercise.sets);
    return saveSets(session);
}
