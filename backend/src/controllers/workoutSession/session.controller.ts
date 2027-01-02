import type { RequestHandler } from "express";

import {
    getActiveWorkout,
    startWorkout,
    skipTodayWorkout,
    setWorkoutPaused,
    cancelWorkout,
    finishWorkout
} from "../../services/workoutSession.service.ts";

import {
    WorkoutSkipAction,
    WorkoutStartMode
} from "../../types/workoutSession.types.ts";
import { isObjectIdOrHexString } from "mongoose";
import { parseWorkoutVersion } from "../../services/workoutSession/session.helpers.ts";
import { getWorkoutRestState } from "../../utils/workoutRestState.ts";
import { updateWorkoutFeedback } from "../../services/workoutSession/feedback.service.ts";

export const updateWorkoutFeedbackController: RequestHandler = async (req, res) => {
    const { feedback, version } = req.body ?? {};
    const session = await updateWorkoutFeedback(
        req.auth!.userId, String(req.params.sessionId), feedback, parseWorkoutVersion(version)
    );
    res.status(200).json({ success: true, data: session });
};

// Get currently active workout
export const getActiveWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const session = await getActiveWorkout(req.auth!.userId);
    const restTimer = session && getWorkoutRestState(session);

    res.status(200).json({
        success: true,
        data: restTimer ? { ...session, restTimer } : session
    });
};


// Start or resume workout
export const startWorkoutController: RequestHandler =async (req, res) => {
        const body = req.body ?? {};
        if (typeof body !== "object" || Array.isArray(body) ||
            Object.keys(body).some(k => !["freestyle", "mode", "programId", "workoutDayId"].includes(k))) {
            throw new Error("Invalid workout start data");
        }
        const { freestyle, mode, programId, workoutDayId } = body;
        const requestKey = req.get("Idempotency-Key");

        if (
            freestyle !== undefined &&
            typeof freestyle !== "boolean"
        ) {
            throw new Error("Invalid freestyle option");
        }
        if (mode !== undefined && (!Object.values(WorkoutStartMode).includes(mode) ||
            (freestyle !== undefined && freestyle !== (mode === WorkoutStartMode.FREESTYLE)))) {
            throw new Error("Invalid workout start mode");
        }
        if ((programId !== undefined || workoutDayId !== undefined) &&
            (mode !== WorkoutStartMode.UNSCHEDULED ||
                !isObjectIdOrHexString(programId) || typeof programId !== "string" ||
                !isObjectIdOrHexString(workoutDayId) || typeof workoutDayId !== "string")) {
            throw new Error("Invalid unscheduled workout program or day ID");
        }
        if (requestKey !== undefined && !/^[A-Za-z0-9._:-]{1,128}$/.test(requestKey)) {
            throw new Error("Invalid workout start request key");
        }

        const session = await startWorkout(
            req.auth!.userId,
            {
                mode: mode ?? (freestyle ? WorkoutStartMode.FREESTYLE : undefined),
                programId: programId?.toLowerCase(),
                workoutDayId: workoutDayId?.toLowerCase(),
                requestKey
            }
        );

        res.status(200).json({
            success: true,
            data: session
        });
};

function workoutPauseController(paused: boolean): RequestHandler {
    return async (req, res) => {
        const version = parseWorkoutVersion(req.body?.version);
        if (version === undefined) {
            throw new Error("Invalid workout version");
        }
        const session = await setWorkoutPaused(
            req.auth!.userId, String(req.params.sessionId), paused, version
        );
        res.status(200).json({ success: true, data: session });
    };
}

export const pauseWorkoutController = workoutPauseController(true);
export const resumeWorkoutController = workoutPauseController(false);

// Skip today's workout
export const skipTodayWorkoutController: RequestHandler =async (req, res) => {
        const {
            reason,
            action = WorkoutSkipAction.SKIP,
            rescheduledTo,
            advanceRotation
        } = req.body ?? {};

        if (
            reason !== undefined &&
            typeof reason !== "string"
        ) {
            throw new Error("Invalid skip reason");
        }

        if (!Object.values(WorkoutSkipAction).includes(action)) {
            throw new Error("Invalid workout skip action");
        }

        if (
            advanceRotation !== undefined &&
            typeof advanceRotation !== "boolean"
        ) {
            throw new Error("Invalid rotation advancement");
        }

        const session = await skipTodayWorkout(
            req.auth!.userId,
            reason,
            action,
            rescheduledTo,
            advanceRotation
        );

        res.status(200).json({
            success: true,
            data: session
        });
};


// Cancel active workout
export const cancelWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);

    const session = await cancelWorkout(
        req.auth!.userId,
        sessionId,
        parseWorkoutVersion(req.body?.version)
    );

    res.status(200).json({
        success: true,
        data: session
    });
};


// Complete active workout
export const finishWorkoutController: RequestHandler = async (
    req,
    res
) => {
    const sessionId = String(req.params.sessionId);
    const body = req.body ?? {};
    if (typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid workout finish data");
    }
    const { notes, outcome } = body;

    if (notes !== undefined && (typeof notes !== "string" || notes.length > 2000)) {
        throw new Error("Invalid workout notes");
    }
    if (outcome !== undefined && outcome !== "completed" && outcome !== "partial") {
        throw new Error("Invalid workout finish outcome");
    }

    const session = await finishWorkout(
        req.auth!.userId,
        sessionId,
        notes,
        outcome === "partial",
        parseWorkoutVersion(body.version)
    );

    res.status(200).json({
        success: true,
        data: session
    });
};
