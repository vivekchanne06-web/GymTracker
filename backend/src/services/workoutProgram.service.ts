import { captureSchedule } from "./analytics/schedule.ts";
import { getExercisesBySlugs } from "./exercise.service.ts";
import { compatibleLoadProgression } from "../validators/loadProgression.validator.ts";
import { validateWorkoutExerciseSlots } from "../validators/workoutProgram.validator.ts";
import type { IWorkoutDay } from "../types/workoutPlan.types.ts";
import { TrackingType } from "../types/exercise.types.ts";
import { getWorkoutTemplate } from "../data/workoutTemplates.ts";
import type {
    IWorkoutExercise,
    IWorkoutExerciseOption
} from "../types/workoutPlan.types.ts";

import { WorkoutProgram } from "../models/workoutPlan.model.ts";
import { getPreferences } from "./profile.service.ts";
import { WorkoutPlanSource } from "../types/workoutPlan.types.ts";
import { validateWorkoutProgramInput } from "../validators/workoutProgram.validator.ts";
import Profile from "../models/profile.model.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import { WorkoutStatus } from "../types/workoutSession.types.ts";
import { Types, isObjectIdOrHexString } from "mongoose";

function validateTrackingTargets(
    option: Partial<IWorkoutExerciseOption>,
    trackingType: TrackingType
) {
    const supportsReps =
        trackingType === TrackingType.WEIGHT_REPS ||
        trackingType === TrackingType.REPS ||
        trackingType === TrackingType.RESISTANCE_REPS;

    const supportsDuration =
        trackingType === TrackingType.DURATION ||
        trackingType === TrackingType.WEIGHT_DURATION ||
        trackingType === TrackingType.DURATION_DISTANCE ||
        trackingType === TrackingType.DURATION_RESISTANCE;

    const supportsWeight =
        trackingType === TrackingType.WEIGHT_REPS ||
        trackingType === TrackingType.WEIGHT_DURATION;

    const supportsDistance =
        trackingType === TrackingType.DURATION_DISTANCE;

    const supportsResistance =
        trackingType === TrackingType.DURATION_RESISTANCE ||
        trackingType === TrackingType.RESISTANCE_REPS;

    if (
        !supportsReps &&
        (option.minReps !== undefined || option.maxReps !== undefined)
    ) {
        throw new Error("Invalid repetition targets for exercise");
    }

    if (
        !supportsDuration &&
        (option.minDuration !== undefined || option.maxDuration !== undefined)
    ) {
        throw new Error("Invalid duration targets for exercise");
    }

    if (!supportsWeight && option.targetWeight !== undefined) {
        throw new Error("Invalid weight target for exercise");
    }

    if (!supportsDistance && option.targetDistance !== undefined) {
        throw new Error("Invalid distance target for exercise");
    }

    if (!supportsResistance && option.targetResistance !== undefined) {
        throw new Error("Invalid resistance target for exercise");
    }
}

export async function validateProgramExercises(
    userId: string,
    input: unknown,
    defaultRestSeconds: number,
    existingExerciseSlugs: ReadonlySet<string> = new Set()
): Promise<IWorkoutExercise[]> {

    const slots = validateWorkoutExerciseSlots(
        input,
        defaultRestSeconds
    );

    const slugs = [...new Set(
        slots.flatMap(slot =>
            slot.options.map(option => option.exerciseSlug)
        )
    )];

    if (!slugs.length) return [];

    const exercises = await getExercisesBySlugs(
        userId,
        slugs,
        true
    );

    const exerciseMap = new Map(
        exercises.map(exercise => [exercise.slug, exercise])
    );

    return slots.map(slot => ({
        ...slot,
        options: slot.options.map(option => {
            const exercise = exerciseMap.get(
                option.exerciseSlug
            );

            if (!exercise) {
                throw new Error("Invalid exercise reference");
            }

            const archived =
                exercise.isActive === false ||
                ("isArchived" in exercise && exercise.isArchived === true);

            if (
                archived &&
                !existingExerciseSlugs.has(option.exerciseSlug)
            ) {
                throw new Error("Invalid archived exercise reference");
            }

            validateTrackingTargets(
                option,
                exercise.trackingType
            );

            const perSide = option.perSide ?? exercise.perSide ?? false;
            if (option.loadProgression && !compatibleLoadProgression(option.loadProgression, exercise, perSide)) {
                throw new Error("Invalid equipment load progression for exercise");
            }
            return { ...option, perSide };
        })
    }));
}

export async function buildWorkoutProgramData(
    userId: string,
    input: unknown,
    existingDays: IWorkoutDay[] = []
) {
    const program = validateWorkoutProgramInput(input);

    const { defaultRestSeconds } = await getPreferences(userId);

    const existingSlugsByDay = new Map(
        existingDays.map(day => [
            String(day._id),
            new Set(
                day.exercises.flatMap(slot =>
                    slot.options.map(option => option.exerciseSlug)
                )
            )
        ])
    );

    const days = await Promise.all(
        program.days.map(async day => ({
            ...day,
            exercises: await validateProgramExercises(
                userId,
                day.exercises,
                defaultRestSeconds,
                existingSlugsByDay.get(String(day._id))
            )
        }))
    );

    return {
        ...program,
        days
    };
}

export async function createWorkoutProgram(
    userId: string,
    input: unknown
) {
    const data = await buildWorkoutProgramData(userId, input);

    const program = await WorkoutProgram.create({
        ...data,
        userId,
        source: WorkoutPlanSource.MANUAL
    });

    return program.toObject();
}

export async function listWorkoutPrograms(
    userId: string,
    includeArchived = false
) {
    return WorkoutProgram.find({
        userId,
        schemaVersion: 2,
        ...(includeArchived ? {} : {
            isArchived: false
        })
    })
        .sort({ updatedAt: -1 })
        .lean();
}

export async function getWorkoutProgram(
    userId: string,
    programId: string
) {
    if (!isObjectIdOrHexString(programId)) {
        throw new Error("Invalid workout plan ID");
    }

    const program = await WorkoutProgram.findOne({
        _id: programId,
        userId,
        schemaVersion: 2
    }).lean();

    if (!program) {
        throw new Error("Workout plan not found");
    }

    return program;
}

export async function updateWorkoutProgram(
    userId: string,
    programId: string,
    input: unknown,
    expectedVersion: number
) {
    if (!isObjectIdOrHexString(programId)) {
        throw new Error("Invalid workout plan ID");
    }

    if (
        !Number.isInteger(expectedVersion) ||
        expectedVersion < 0
    ) {
        throw new Error("Invalid workout plan version");
    }

    const program = await WorkoutProgram.findOne({
        _id: programId,
        userId,
        schemaVersion: 2,
        isArchived: false
    });

    if (!program) {
        throw new Error("Workout plan not found");
    }

    if (program.version !== expectedVersion) {
        throw new Error("Workout plan version conflict");
    }

    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Invalid workout program");
    }

    const request = input as Record<string, unknown>;

    const data = await buildWorkoutProgramData(
        userId,
        {
            ...request,
            isDraft: request.isDraft === undefined
                ? program.isDraft
                : request.isDraft
        },
        program.days
    );

    if (!program.isDraft && data.isDraft) {
        throw new Error("Invalid return to draft");
    }

    program.set(data);

    await program.save();
    await captureSchedule(userId,programId);
    return program.toObject();
}

export async function createWorkoutProgramFromTemplate(
    userId: string,
    templateId: string,
    name?: string
) {
    const template = getWorkoutTemplate(templateId);

    if (!template) {
        throw new Error("Workout template not found");
    }

    const data = await buildWorkoutProgramData(userId, {
        name: name ?? template.name,
        description: template.description,
        days: template.days,
        isDraft: template.days.length === 0
    });

    const program = await WorkoutProgram.create({
        ...data,
        userId,
        source: WorkoutPlanSource.TEMPLATE,
        templateId: template.id,
        templateVersion: template.version
    });

    return program.toObject();
}

async function ensureNoActiveWorkout(userId: string) {
    const active = await WorkoutSession.exists({
        userId,
        status: WorkoutStatus.IN_PROGRESS
    });

    if (active) {
        throw new Error(
            "Complete or cancel your active workout first"
        );
    }
}

export async function activateWorkoutProgram(
    userId: string,
    programId: string
) {
    const program = await getWorkoutProgram(
        userId,
        programId
    );

    if (program.isDraft || program.isArchived) {
        throw new Error("Invalid workout plan for activation");
    }

    await ensureNoActiveWorkout(userId);

    try {
        await Profile.updateOne(
            { userId },
            {
                $set: {
                    activeWorkoutPlanId: program._id
                }
            },
            {
                upsert: true,
                runValidators: true
            }
        );
    } catch (error) {
        // Handle concurrent profile creation.
        if (
            !(error instanceof Error) ||
            !("code" in error) ||
            error.code !== 11000
        ) {
            throw error;
        }

        await Profile.updateOne(
            { userId },
            {
                $set: {
                    activeWorkoutPlanId: program._id
                }
            },
            { runValidators: true }
        );
    }

    // Recheck in case the program was concurrently archived.
    const available = await WorkoutProgram.exists({
        _id: program._id,
        userId,
        schemaVersion: 2,
        isDraft: false,
        isArchived: false
    });

    if (!available) {
        await Profile.updateOne(
            {
                userId,
                activeWorkoutPlanId: program._id
            },
            {
                $set: {
                    activeWorkoutPlanId: null
                }
            }
        );

        throw new Error("Workout plan not found");
    }

    await captureSchedule(userId,programId);
    return {
        activeWorkoutPlanId: program._id
    };
}

export async function deactivateWorkoutProgram(
    userId: string,
    programId: string
) {
    const program = await getWorkoutProgram(
        userId,
        programId
    );

    await ensureNoActiveWorkout(userId);

    const result = await Profile.updateOne(
        {
            userId,
            activeWorkoutPlanId: program._id
        },
        {
            $set: {
                activeWorkoutPlanId: null
            }
        }
    );

    if (result.modifiedCount) await captureSchedule(userId);
    return {
        deactivated: result.modifiedCount > 0
    };
}

export async function archiveWorkoutProgram(
    userId: string,
    programId: string
) {
    if (!isObjectIdOrHexString(programId)) {
        throw new Error("Invalid workout plan ID");
    }

    const program = await WorkoutProgram.findOne({
        _id: programId,
        userId,
        schemaVersion: 2
    });

    if (!program) {
        throw new Error("Workout plan not found");
    }

    const activeWorkout = await WorkoutSession.exists({
        userId,
        workoutPlanId: {
            $in: [
                program._id,
                ...(program.legacyDayIds ?? [])
            ]
        },
        status: WorkoutStatus.IN_PROGRESS
    });

    if (activeWorkout) {
        throw new Error(
            "Complete or cancel your active workout first"
        );
    }

    if (!program.isArchived) {
        program.isArchived = true;

        await program.save();
    }

    const archived = await Profile.updateOne(
        {
            userId,
            activeWorkoutPlanId: program._id
        },
        {
            $set: {
                activeWorkoutPlanId: null
            }
        }
    );

    if (archived.modifiedCount) await captureSchedule(userId);
    return program.toObject();
}

export async function duplicateWorkoutProgram(
    userId: string,
    programId: string,
    name?: string
) {
    const original = await getWorkoutProgram(
        userId,
        programId
    );

    const dayIdMap = new Map<string, Types.ObjectId>();

    const days = original.days.map(day => {
        const newId = new Types.ObjectId();

        dayIdMap.set(String(day._id), newId);

        return {
            ...day,
            _id: newId
        };
    });

    const schedule = {
        ...original.schedule,

        paused: false,

        weekdays: original.schedule.weekdays.map(assignment => ({
            weekday: assignment.weekday,

            workoutDayId: dayIdMap.get(
                String(assignment.workoutDayId)
            )
        }))
    };

    const data = await buildWorkoutProgramData(userId, {
        name: name ?? `${original.name.slice(0, 93)} (Copy)`,
        description: original.description,
        days,
        schedule,
        isDraft: original.isDraft
    });

    const program = await WorkoutProgram.create({
        ...data,
        userId,
        source: original.source,
        templateId: original.templateId,
        templateVersion: original.templateVersion
    });

    return program.toObject();
}

export async function updateWorkoutProgramSchedule(
    userId: string,
    programId: string,
    input: unknown,
    expectedVersion: number
) {
    if (!isObjectIdOrHexString(programId)) {
        throw new Error("Invalid workout plan ID");
    }

    if (
        !Number.isInteger(expectedVersion) ||
        expectedVersion < 0
    ) {
        throw new Error("Invalid workout plan version");
    }

    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Invalid schedule configuration");
    }

    const program = await WorkoutProgram.findOne({
        _id: programId,
        userId,
        schemaVersion: 2,
        isArchived: false
    });

    if (!program) {
        throw new Error("Workout plan not found");
    }

    if (program.version !== expectedVersion) {
        throw new Error("Workout plan version conflict");
    }

    const existing = program.toObject();

    const validated = validateWorkoutProgramInput({
        ...existing,
        schedule: {
            ...existing.schedule,
            ...input
        }
    });

    program.set({
        schedule: validated.schedule
    });

    await program.save();
    await captureSchedule(userId,programId);
    return program.toObject();
}