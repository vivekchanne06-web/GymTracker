import type { RequestHandler } from "express";

import {
    updateWorkoutSet,
    addWorkoutSet,
    removeWorkoutSet,
    reorderWorkoutSets
} from "../../services/workoutSession.service.ts";
import { parseWorkoutVersion } from "../../services/workoutSession/session.helpers.ts";

function setMutationBody(input: unknown) {
    const body = input ?? {};
    if (typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid workout set data");
    }
    const { version, ...fields } = body as Record<string, unknown>;
    return { fields, version: parseWorkoutVersion(version) };
}

// Update actual metrics and completion
export const updateWorkoutSetController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const exerciseIndex = String(req.params.exerciseIndex);
    const setRef = String(req.params.setRef);
    const { fields, version } = setMutationBody(req.body);

    const session = await updateWorkoutSet(
        req.auth!.userId,
        sessionId,
        exerciseIndex,
        setRef,
        fields,
        version
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Add an extra workout set
export const addWorkoutSetController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const exerciseIndex = String(req.params.exerciseIndex);
    const { fields, version } = setMutationBody(req.body);
    const key = req.get("Idempotency-Key");
    if (key !== undefined && !/^[A-Za-z0-9._:-]{1,128}$/.test(key)) {
        throw new Error("Invalid workout set request key");
    }

    const session = await addWorkoutSet(
        req.auth!.userId,
        sessionId,
        exerciseIndex,
        fields,
        version,
        key
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Remove a workout set
export const removeWorkoutSetController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const exerciseIndex = String(req.params.exerciseIndex);
    const setRef = String(req.params.setRef);

    const session = await removeWorkoutSet(
        req.auth!.userId,
        sessionId,
        exerciseIndex,
        setRef,
        parseWorkoutVersion(req.body?.version)
    );

    res.status(200).json({
        success: true,
        data: session
    });
};

export const reorderWorkoutSetsController: RequestHandler = async (req, res) => {
    const { fromSetNumber, toSetNumber, version: rawVersion } = req.body ?? {};
    if (!Number.isSafeInteger(fromSetNumber) || fromSetNumber < 1 ||
        !Number.isSafeInteger(toSetNumber) || toSetNumber < 1) {
        throw new Error("Invalid workout set numbers");
    }
    const version = parseWorkoutVersion(rawVersion);
    if (version === undefined) throw new Error("Invalid workout version");

    const session = await reorderWorkoutSets(
        req.auth!.userId, String(req.params.sessionId), String(req.params.exerciseIndex),
        fromSetNumber, toSetNumber, version
    );
    res.status(200).json({ success: true, data: session });
};
