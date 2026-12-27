import { Types, isObjectIdOrHexString } from "mongoose";
import { MuscleGroup } from "../types/exercise.types.ts";
import { parsePlannedLoadProgression } from "./loadProgression.validator.ts";

import {
    CardioType,
    CardioIntensity,
    WorkoutScheduleMode
} from "../types/workoutPlan.types.ts";

function asObject(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Invalid workout configuration");
    }

    return value as Record<string, unknown>;
}

function numberField(
    value: unknown,
    field: string,
    min: number,
    integer = false
): number | undefined {
    if (value === undefined) return undefined;

    if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < min ||
        (integer && !Number.isInteger(value))
    ) {
        throw new Error(`Invalid ${field}`);
    }

    return value;
}

export function validateWorkoutExerciseSlots(
    input: unknown,
    defaultRestSeconds: number
) {
    if (!Array.isArray(input)) {
        throw new Error("Invalid workout exercises");
    }

    const slotNames = new Set<string>();

    return input.map(value => {
        const slot = asObject(value);

        if (
            typeof slot.name !== "string" ||
            !slot.name.trim() ||
            slot.name.trim().length > 100
        ) {
            throw new Error("Invalid exercise slot name");
        }

        const name = slot.name.trim();
        const normalizedName = name.toLowerCase();

        if (slotNames.has(normalizedName)) {
            throw new Error("Invalid duplicate exercise slot");
        }

        slotNames.add(normalizedName);

        const sets = numberField(slot.sets, "sets", 1, true);
        const warmupSets =
            numberField(slot.warmupSets, "warmup sets", 0, true) ?? 0;

        if (sets === undefined || sets + warmupSets > 30) {
            throw new Error("Invalid total set count");
        }

        if (!Array.isArray(slot.options) || !slot.options.length) {
            throw new Error("Invalid exercise options");
        }

        const slugs = new Set<string>();

        const options = slot.options.map(value => {
            const option = asObject(value);

            if (typeof option.exerciseSlug !== "string") {
                throw new Error("Invalid exercise slug");
            }

            const exerciseSlug =
                option.exerciseSlug.trim().toLowerCase();

            if (
                !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(exerciseSlug) ||
                exerciseSlug.length > 120 ||
                slugs.has(exerciseSlug)
            ) {
                throw new Error("Invalid exercise slug");
            }

            slugs.add(exerciseSlug);

            const minReps =
                numberField(option.minReps, "minimum reps", 1, true);

            const maxReps =
                numberField(option.maxReps, "maximum reps", 1, true);

            const minDuration =
                numberField(option.minDuration, "minimum duration", 1);

            const maxDuration =
                numberField(option.maxDuration, "maximum duration", 1);

            const targetWeight =
                numberField(option.targetWeight, "target weight", 0);

            const targetDistance =
                numberField(option.targetDistance, "target distance", 0);

            const targetResistance =
                numberField(option.targetResistance, "target resistance", 0);

            const restSeconds =
                numberField(option.restSeconds, "rest seconds", 0, true)
                ?? defaultRestSeconds;

            if (
                minReps !== undefined &&
                maxReps !== undefined &&
                minReps > maxReps
            ) {
                throw new Error("Invalid repetition range");
            }

            if (
                minDuration !== undefined &&
                maxDuration !== undefined &&
                minDuration > maxDuration
            ) {
                throw new Error("Invalid duration range");
            }

            if (
                !Number.isInteger(restSeconds) ||
                restSeconds < 0 ||
                restSeconds > 3600
            ) {
                throw new Error("Invalid rest duration");
            }

            if (
                option.perSide !== undefined &&
                typeof option.perSide !== "boolean"
            ) {
                throw new Error("Invalid per-side configuration");
            }

            return {
                exerciseSlug,
                minReps,
                maxReps,
                minDuration,
                maxDuration,
                targetWeight,
                targetDistance,
                targetResistance,
                restSeconds,
                perSide: option.perSide,
                loadProgression: parsePlannedLoadProgression(option.loadProgression)
            };
        });

        return {
            name,
            sets,
            warmupSets,
            options
        };
    });
}

function requiredText(value: unknown, field: string, max: number) {
    if (
        typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > max
    ) {
        throw new Error(`Invalid ${field}`);
    }

    return value.trim();
}

function booleanField(value: unknown, fallback: boolean) {
    if (value === undefined) return fallback;

    if (typeof value !== "boolean") {
        throw new Error("Invalid boolean value");
    }

    return value;
}

function validateCardioRoutine(input: unknown) {
    if (input === undefined) return undefined;

    const cardio = asObject(input);

    if (!Array.isArray(cardio.options) || !cardio.options.length) {
        throw new Error("Invalid cardio options");
    }

    return {
        options: cardio.options.map(value => {
            const option = asObject(value);

            const type = Object.values(CardioType)
                .find(item => item === option.type);

            const intensity = Object.values(CardioIntensity)
                .find(item => item === option.intensity);

            if (!type || !intensity) {
                throw new Error("Invalid cardio configuration");
            }

            return {
                type,
                intensity,
                durationMinutes: numberField(
                    option.durationMinutes, "cardio duration", 1
                ),
                speed: numberField(option.speed, "cardio speed", 0),
                incline: numberField(option.incline, "cardio incline", 0),
                resistance: numberField(
                    option.resistance, "cardio resistance", 0
                )
            };
        })
    };
}

export function validateWorkoutProgramInput(input: unknown) {
    const program = asObject(input);

    if (!Array.isArray(program.days)) {
        throw new Error("Invalid workout days");
    }

    const days = program.days.map(value => {
        const day = asObject(value);

        if (
            day._id !== undefined &&
            !isObjectIdOrHexString(day._id)
        ) {
            throw new Error("Invalid workout day ID");
        }

        const muscleGroups = day.muscleGroups === undefined
            ? []
            : day.muscleGroups;

        if (
            !Array.isArray(muscleGroups) ||
            muscleGroups.some(
                muscle => !Object.values(MuscleGroup).includes(muscle)
            )
        ) {
            throw new Error("Invalid muscle groups");
        }

        if (!Array.isArray(day.exercises)) {
            throw new Error("Invalid workout exercises");
        }

        return {
            _id: day._id === undefined
                ? new Types.ObjectId()
                : new Types.ObjectId(String(day._id)),

            name: requiredText(day.name, "workout day name", 100),

            split: day.split === undefined
                ? undefined
                : requiredText(day.split, "split", 100),

            muscleGroups: [...new Set<MuscleGroup>(muscleGroups)],

            exercises: day.exercises as unknown[],

            cardio: validateCardioRoutine(day.cardio)
        };
    });

    const schedule = program.schedule === undefined
        ? {}
        : asObject(program.schedule);

    const mode = schedule.mode === undefined
        ? WorkoutScheduleMode.ROTATION
        : Object.values(WorkoutScheduleMode)
            .find(item => item === schedule.mode);

    if (!mode) {
        throw new Error("Invalid schedule mode");
    }

    const assignments = schedule.weekdays === undefined
        ? []
        : schedule.weekdays;

    if (!Array.isArray(assignments)) {
        throw new Error("Invalid weekday assignments");
    }

    const weekdays = assignments.map(value => {
        const assignment = asObject(value);

        const weekday = numberField(
            assignment.weekday,
            "weekday",
            0,
            true
        );

        if (
            weekday === undefined ||
            weekday > 6 ||
            !isObjectIdOrHexString(assignment.workoutDayId)
        ) {
            throw new Error("Invalid weekday assignment");
        }

        return {
            weekday,
            workoutDayId: new Types.ObjectId(
                String(assignment.workoutDayId)
            )
        };
    });

    return {
        name: requiredText(program.name, "program name", 100),

        description: program.description === undefined
            ? undefined
            : requiredText(program.description, "description", 1000),

        days,

        schedule: {
            mode,
            weekdays,
            advanceOnSkip: booleanField(
                schedule.advanceOnSkip, false
            ),
            paused: booleanField(schedule.paused, false)
        },

        isDraft: booleanField(program.isDraft, true)
    };
}