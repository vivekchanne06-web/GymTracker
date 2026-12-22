import type { RequestHandler } from "express";
import {
    replaceExercise, addExercise, updateExerciseNotes, setExerciseSkipped, removeExercise, reorderExercises
} from "../../services/workoutSession.service.ts";
import { parseWorkoutVersion } from "../../services/workoutSession/session.helpers.ts";

export const replaceExerciseController: RequestHandler = async (req, res) => {
    const { newExerciseSlug, substitution, reason, version } = req.body ?? {};
    if (typeof newExerciseSlug !== "string" || !newExerciseSlug.trim()) throw new Error("Invalid exercise slug");
    if (substitution !== undefined && typeof substitution !== "boolean") throw new Error("Invalid exercise substitution");
    if (reason !== undefined && (typeof reason !== "string" || reason.length > 500)) {
        throw new Error("Invalid exercise replacement reason");
    }

    const session = await replaceExercise(
        req.auth!.userId, String(req.params.sessionId), String(req.params.exerciseIndex), newExerciseSlug.trim(),
        { substitution, reason: reason?.trim() || undefined, version: parseWorkoutVersion(version) }
    );
    res.status(200).json({ success: true, data: session });
};

export const addExerciseController: RequestHandler = async (req, res) => {
    const { exerciseSlug, sets = 3, perSide, plannedRestSeconds, version } = req.body ?? {};
    if (typeof exerciseSlug !== "string" || !exerciseSlug.trim()) throw new Error("Invalid exercise slug");
    if (perSide !== undefined && typeof perSide !== "boolean") throw new Error("Invalid perSide value");
    if (plannedRestSeconds !== undefined &&
        (!Number.isInteger(plannedRestSeconds) || plannedRestSeconds < 0 || plannedRestSeconds > 3600)) {
        throw new Error("Invalid planned rest seconds");
    }

    const session = await addExercise(
        req.auth!.userId, String(req.params.sessionId), exerciseSlug, sets, perSide,
        plannedRestSeconds, parseWorkoutVersion(version)
    );
    res.status(200).json({ success: true, data: session });
};

export const updateExerciseNotesController: RequestHandler = async (req, res) => {
    const notes = req.body?.notes;
    if (notes !== null && (typeof notes !== "string" || notes.length > 2000)) {
        throw new Error("Invalid exercise notes");
    }
    const session = await updateExerciseNotes(
        req.auth!.userId, String(req.params.sessionId), String(req.params.exerciseIndex),
        notes, parseWorkoutVersion(req.body?.version)
    );
    res.status(200).json({ success: true, data: session });
};

function exerciseSkipController(skipped: boolean): RequestHandler {
    return async (req, res) => {
        const session = await setExerciseSkipped(
            req.auth!.userId, String(req.params.sessionId), String(req.params.exerciseIndex),
            skipped, parseWorkoutVersion(req.body?.version)
        );
        res.status(200).json({ success: true, data: session });
    };
}
export const skipExerciseController = exerciseSkipController(true);
export const unskipExerciseController = exerciseSkipController(false);

export const removeExerciseController: RequestHandler = async (req, res) => {
    const { removePlanned, version } = req.body ?? {};
    if (removePlanned !== undefined && typeof removePlanned !== "boolean") {
        throw new Error("Invalid planned exercise removal");
    }
    const session = await removeExercise(
        req.auth!.userId, String(req.params.sessionId), String(req.params.exerciseIndex),
        removePlanned === true, parseWorkoutVersion(version)
    );
    res.status(200).json({ success: true, data: session });
};

export const reorderExercisesController: RequestHandler = async (req, res) => {
    const { fromIndex, toIndex, version } = req.body ?? {};
    const session = await reorderExercises(
        req.auth!.userId, String(req.params.sessionId), fromIndex, toIndex, parseWorkoutVersion(version)
    );
    res.status(200).json({ success: true, data: session });
};
