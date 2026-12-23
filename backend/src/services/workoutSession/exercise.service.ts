import { Types } from "mongoose";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import {
    WorkoutSetStatus, WorkoutSetType, type IWorkoutSessionExercise, type IWorkoutSet
} from "../../types/workoutSession.types.ts";
import { getExerciseBySlug } from "../exercise.service.ts";
import { getPreferences } from "../profile.service.ts";
import {
    assertWorkoutVersion, createWorkoutSet, getEditableSession, getSessionExercise,
    getSessionExerciseIndex, MAX_EXERCISES_PER_WORKOUT, MAX_SETS_PER_EXERCISE
} from "./session.helpers.ts";

async function editable(userId: string, sessionId: string, version?: number) {
    const session = await getEditableSession(userId, sessionId);
    assertWorkoutVersion(session, version);
    return session;
}

async function saveExercises(session: Awaited<ReturnType<typeof editable>>) {
    session.markModified("exercises");
    await session.save();
    return session.toObject();
}

export async function setEquipmentContext(userId:string,id:string,ref:string,body:{version?:number;equipmentContextId?:string}) {
    const context = body?.equipmentContextId;
    if (!Number.isSafeInteger(body?.version) || typeof context !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(context))
        throw new Error("Invalid equipment context");
    const session = await editable(userId,id,body.version);
    const exercise = getSessionExercise(session.exercises,ref);
    if (exercise.sets.some(recorded)) throw new Error("Invalid equipment change after logging");
    exercise.equipmentContextId=context;
    return saveExercises(session);
}

function recorded(set: IWorkoutSet) {
    return set.completed || set.status === WorkoutSetStatus.INCOMPLETE || set.status === WorkoutSetStatus.SKIPPED;
}

export async function replaceExercise(
    userId: string, sessionId: string, reference: string, newExerciseSlug: string,
    options: { substitution?: boolean; reason?: string; version?: number } = {}
) {
    const session = await editable(userId, sessionId, options.version);
    const index = getSessionExerciseIndex(session.exercises, reference);
    const current = getSessionExercise(session.exercises, index);
    const slug = newExerciseSlug.toLowerCase();
    if (current.exerciseSlug === slug) return session.toObject();

    const snapshot = session.planSnapshot;
    const plan = snapshot?.day ?? (current.slotName && session.workoutPlanId
        ? await WorkoutPlan.findOne({ _id: session.workoutPlanId, userId, schemaVersion: { $ne: 2 } }).lean()
        : null);
    const slot = current.plannedSlotIndex !== undefined
        ? plan?.exercises[current.plannedSlotIndex]
        : plan?.exercises.find(item => item.name === current.slotName);
    const selected = slot?.options.find(option => option.exerciseSlug === slug);
    if (!selected && !options.substitution) {
        if (!plan) throw new Error("Workout plan not found");
        if (!slot) throw new Error("Exercise slot not found");
        throw new Error("Invalid exercise alternative");
    }

    const saved = selected && snapshot?.exerciseMetadata.find(exercise => exercise.exerciseSlug === slug);
    const catalog = saved ? null : await getExerciseBySlug(userId, slug, Boolean(selected));
    if (!saved && !catalog) throw new Error("Exercise not found");

    const retained = current.sets.filter(recorded);
    const remaining = current.sets.filter(set => !recorded(set));
    if (!remaining.length) throw new Error("Add an unfinished set before replacing");
    if (retained.length && session.exercises.length >= MAX_EXERCISES_PER_WORKOUT) {
        throw new Error("Invalid workout exercise count");
    }

    const replacement: IWorkoutSessionExercise = {
        exerciseId: new Types.ObjectId(),
        exerciseSlug: slug,
        exerciseName: saved?.exerciseName ?? catalog?.name,
        trackingType: saved?.trackingType ?? catalog!.trackingType,
        exerciseType: saved?.exerciseType ?? catalog?.exerciseType,
        equipment: saved?.equipment ?? catalog?.equipment,
        primaryMuscles: saved?.primaryMuscles ?? catalog?.primaryMuscles,
        secondaryMuscles: saved?.secondaryMuscles ?? catalog?.secondaryMuscles,
        slotName: current.slotName,
        plannedSlotIndex: current.plannedSlotIndex,
        plannedExerciseSlug: current.plannedExerciseSlug ?? slot?.options[0]?.exerciseSlug,
        replacedExerciseSlug: current.exerciseSlug,
        replacedExerciseId: current.exerciseId,
        replacementReason: options.reason,
        plannedRestSeconds: selected?.restSeconds ?? current.plannedRestSeconds,
        perSide: selected?.perSide ?? catalog?.perSide ?? false,
        skipped: false,
        sets: remaining.map((set, position) => createWorkoutSet(
            position + 1, set.setType ?? (set.isWarmup ? WorkoutSetType.WARM_UP : WorkoutSetType.WORKING),
            set.plannedSetNumber
        ))
    };

    if (retained.length) {
        current.sets = retained;
        current.sets.forEach((set, position) => { set.setNumber = position + 1; });
        session.exercises.splice(index + 1, 0, replacement);
    } else {
        session.exercises.splice(index, 1, replacement);
    }
    return saveExercises(session);
}

export async function addExercise(
    userId: string, sessionId: string, exerciseSlug: string, sets = 3, perSide?: boolean,
    plannedRestSeconds?: number, version?: number
) {
    const session = await editable(userId, sessionId, version);
    if (!Number.isInteger(sets) || sets < 1 || sets > MAX_SETS_PER_EXERCISE) {
        throw new Error(`Invalid number of sets. Allowed range: 1-${MAX_SETS_PER_EXERCISE}`);
    }
    if (session.exercises.length >= MAX_EXERCISES_PER_WORKOUT) throw new Error("Invalid workout exercise count");
    const exercise = await getExerciseBySlug(userId, exerciseSlug);
    if (!exercise) throw new Error("Exercise not found");

    session.exercises.push({
        exerciseId: new Types.ObjectId(),
        exerciseSlug: exercise.slug,
        exerciseName: exercise.name,
        trackingType: exercise.trackingType,
        exerciseType: exercise.exerciseType,
        equipment: exercise.equipment,
        primaryMuscles: exercise.primaryMuscles,
        secondaryMuscles: exercise.secondaryMuscles,
        plannedRestSeconds: plannedRestSeconds ?? (await getPreferences(userId)).defaultRestSeconds,
        perSide: perSide ?? exercise.perSide ?? false,
        skipped: false,
        sets: Array.from({ length: sets }, (_, index) => createWorkoutSet(index + 1))
    });
    return saveExercises(session);
}

export async function updateExerciseNotes(
    userId: string, sessionId: string, reference: string, notes: string | null, version?: number
) {
    const session = await editable(userId, sessionId, version);
    const exercise = getSessionExercise(session.exercises, reference);
    exercise.notes = notes?.trim() || undefined;
    return saveExercises(session);
}

export async function setExerciseSkipped(
    userId: string, sessionId: string, reference: string, skipped: boolean, version?: number
) {
    const session = await editable(userId, sessionId, version);
    const exercise = session.exercises[getSessionExerciseIndex(session.exercises, reference)]!;
    if (exercise.skipped === skipped) return session.toObject();
    exercise.skipped = skipped;
    return saveExercises(session);
}

export async function removeExercise(
    userId: string, sessionId: string, reference: string, removePlanned = false, version?: number
) {
    const session = await editable(userId, sessionId, version);
    const index = getSessionExerciseIndex(session.exercises, reference);
    const exercise = session.exercises[index]!;
    if (exercise.slotName && !removePlanned) {
        throw new Error("Preloaded exercises cannot be removed. Skip them instead.");
    }
    if (exercise.sets.some(recorded)) {
        throw new Error("Cannot remove an exercise with completed sets");
    }
    session.exercises.splice(index, 1);
    return saveExercises(session);
}

export async function reorderExercises(
    userId: string, sessionId: string, fromIndex: number, toIndex: number, version?: number
) {
    const session = await editable(userId, sessionId, version);
    const exercises = session.exercises;
    if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex) ||
        fromIndex < 0 || toIndex < 0 || fromIndex >= exercises.length || toIndex >= exercises.length) {
        throw new Error("Invalid exercise index");
    }
    if (fromIndex === toIndex) return session.toObject();

    const [exercise] = exercises.splice(fromIndex, 1);
    exercises.splice(toIndex, 0, exercise!);
    return saveExercises(session);
}
