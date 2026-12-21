import type { RequestHandler } from "express";
import {
    activateWorkoutProgram,
    deactivateWorkoutProgram,
    archiveWorkoutProgram,
    duplicateWorkoutProgram,
    updateWorkoutProgramSchedule
} from "../services/workoutProgram.service.ts";

import {
    getCurrentWorkoutSchedule,
    getNextScheduledWorkout
} from "../services/workoutSchedule.service.ts";
import {
    createWorkoutProgram,
    listWorkoutPrograms,
    getWorkoutProgram,
    updateWorkoutProgram,
    createWorkoutProgramFromTemplate
} from "../services/workoutProgram.service.ts";

import {
    listWorkoutTemplates,
    getWorkoutTemplate
} from "../data/workoutTemplates.ts";

export const createWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const data = await createWorkoutProgram(
            req.auth!.userId,
            req.body
        );

        res.status(201).json({ success: true, data });
    };

export const listWorkoutProgramsController: RequestHandler =
    async (req, res) => {
        const includeArchived = req.query.includeArchived;

        if (
            includeArchived !== undefined &&
            includeArchived !== "true" &&
            includeArchived !== "false"
        ) {
            throw new Error("Invalid archive filter");
        }

        const data = await listWorkoutPrograms(
            req.auth!.userId,
            includeArchived === "true"
        );

        res.status(200).json({ success: true, data });
    };

export const getWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const data = await getWorkoutProgram(
            req.auth!.userId,
            String(req.params.id)
        );

        res.status(200).json({ success: true, data });
    };

export const updateWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const version = req.body?.version;

        if (typeof version !== "number") {
            throw new Error("Invalid workout plan version");
        }

        const data = await updateWorkoutProgram(
            req.auth!.userId,
            String(req.params.id),
            req.body,
            version
        );

        res.status(200).json({ success: true, data });
    };

export const listWorkoutTemplatesController: RequestHandler =
    async (_req, res) => {
        const data = listWorkoutTemplates();

        res.status(200).json({ success: true, data });
    };

export const getWorkoutTemplateController: RequestHandler =
    async (req, res) => {
        const data = getWorkoutTemplate(
            String(req.params.id)
        );

        if (!data) {
            throw new Error("Workout template not found");
        }

        res.status(200).json({ success: true, data });
    };

export const copyWorkoutTemplateController: RequestHandler =
    async (req, res) => {
        const name = req.body?.name;

        if (name !== undefined && typeof name !== "string") {
            throw new Error("Invalid workout program name");
        }

        const data = await createWorkoutProgramFromTemplate(
            req.auth!.userId,
            String(req.params.id),
            name
        );

        res.status(201).json({ success: true, data });
    };


    export const activateWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const data = await activateWorkoutProgram(
            req.auth!.userId,
            String(req.params.id)
        );

        res.status(200).json({ success: true, data });
    };

export const deactivateWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const data = await deactivateWorkoutProgram(
            req.auth!.userId,
            String(req.params.id)
        );

        res.status(200).json({ success: true, data });
    };

export const archiveWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const data = await archiveWorkoutProgram(
            req.auth!.userId,
            String(req.params.id)
        );

        res.status(200).json({ success: true, data });
    };

export const duplicateWorkoutProgramController: RequestHandler =
    async (req, res) => {
        const name = req.body?.name;

        if (name !== undefined && typeof name !== "string") {
            throw new Error("Invalid workout program name");
        }

        const data = await duplicateWorkoutProgram(
            req.auth!.userId,
            String(req.params.id),
            name
        );

        res.status(201).json({ success: true, data });
    };

export const updateWorkoutProgramScheduleController: RequestHandler =
    async (req, res) => {
        const version = req.body?.version;

        if (typeof version !== "number") {
            throw new Error("Invalid workout plan version");
        }

        const data = await updateWorkoutProgramSchedule(
            req.auth!.userId,
            String(req.params.id),
            req.body,
            version
        );

        res.status(200).json({ success: true, data });
    };

export const getCurrentWorkoutScheduleController: RequestHandler =
    async (req, res) => {
        const current = await getCurrentWorkoutSchedule(
            req.auth!.userId
        );

        const data = {
            date: current.date,
            timezone: current.timezone,
            status: current.status,
            programId: current.program?._id ?? null,
            programName: current.program?.name ?? null,
            day: current.day,
            restDays: current.context.restDays,
            trainingDaysPerWeek: current.context.trainingDaysPerWeek,
            completedThisWeek: current.context.completedThisWeek,
            rescheduledWorkout:
                current.context.rescheduledWorkout ?? null
        };

        res.status(200).json({ success: true, data });
    };

export const getNextScheduledWorkoutController: RequestHandler =
    async (req, res) => {
        const data = await getNextScheduledWorkout(
            req.auth!.userId
        );

        res.status(200).json({ success: true, data });
    };