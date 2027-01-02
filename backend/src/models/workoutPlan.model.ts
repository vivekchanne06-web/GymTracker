import mongoose, { Schema } from "mongoose";

import {
    CardioType,
    CardioIntensity,
    WorkoutPlanSource,
    WorkoutScheduleMode,
    type IWorkoutExerciseOption,
    type IPlannedLoadProgression,
    type IWorkoutExercise,
    type ICardioOption,
    type ICardioRoutine,
    type IWorkoutPlan,
    type IWorkoutDay,
    type IWeekdayAssignment,
    type IWorkoutSchedule,
    type IWorkoutProgram
} from "../types/workoutPlan.types.ts";

import { MuscleGroup } from "../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../types/workoutSession.types.ts";
import { parsePlannedLoadProgression } from "../validators/loadProgression.validator.ts";

const plannedLoadProgressionSchema = new Schema<IPlannedLoadProgression>({
    equipmentContextId: { type: String, required: true, match: /^[A-Za-z0-9_-]{1,64}$/ },
    unit: { type: String, required: true, enum: ["kg", "lb"] },
    basis: { type: String, required: true, enum: Object.values(WorkoutLoadBasis) },
    increment: { type: Number, required: true },
    maxLoad: { type: Number, required: true },
    implementCount: { type: Number, enum: [1, 2, null], default: null },
}, { _id: false, strict: "throw" });



// ==================== EXERCISE OPTION ====================

const workoutExerciseOptionSchema = new Schema<IWorkoutExerciseOption>(
    {
        exerciseSlug: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },
        minReps: {
            type: Number,
            min: 1
        },
        maxReps: {
            type: Number,
            min: 1
        },
        minDuration: {
            type: Number,
            min: 1
        },
        maxDuration: {
            type: Number,
            min: 1
        },
        restSeconds: {
            type: Number,
            required: true,
            min: 0
        },
        perSide: {
            type: Boolean,
            default: false
        },
        targetWeight: {
            type: Number,
            min: 0
        },
        targetDistance: {
            type: Number,
            min: 0
        },
        targetResistance: {
            type: Number,
            min: 0
        },
        loadProgression: {
            type: plannedLoadProgressionSchema,
            default: undefined,
            validate: {
                validator: (value: IPlannedLoadProgression & { toObject?: () => unknown }) => {
                    try { return !!parsePlannedLoadProgression(value.toObject?.() ?? value); }
                    catch { return false; }
                },
                message: "Invalid equipment load progression configuration"
            }
        }
    },
    { _id: false }
);


// ==================== WORKOUT EXERCISE ====================

const workoutExerciseSchema = new Schema<IWorkoutExercise>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        sets: {
            type: Number,
            required: true,
            min: 1,
            max: 30,
            validate: Number.isInteger
        },
        options: {
            type: [workoutExerciseOptionSchema],
            required: true,
            validate: {
                validator: (options: IWorkoutExerciseOption[]) =>
                    options.length > 0,
                message: "At least one exercise option is required"
            }
        },
        warmupSets: {
            type: Number,
            min: 0,
            max: 30,
            default: 0,
            validate: Number.isInteger
        }
    },
    { _id: false }
);


// ==================== CARDIO OPTION ====================

const cardioOptionSchema = new Schema<ICardioOption>(
    {
        type: {
            type: String,
            enum: Object.values(CardioType),
            required: true
        },
        intensity: {
            type: String,
            enum: Object.values(CardioIntensity),
            required: true
        },
        durationMinutes: {
            type: Number,
            min: 1
        },
        speed: {
            type: Number,
            min: 0
        },
        incline: {
            type: Number,
            min: 0
        },
        resistance: {
            type: Number,
            min: 0
        }
    },
    { _id: false }
);


// ==================== CARDIO ROUTINE ====================

const cardioRoutineSchema = new Schema<ICardioRoutine>(
    {
        options: {
            type: [cardioOptionSchema],
            validate: {
                validator: (options: ICardioOption[]) =>
                    options.length > 0,
                message: "At least one cardio option is required"
            }
        }
    },
    { _id: false }
);


// ==================== WORKOUT DAY ====================

export const workoutDaySchema = new Schema<IWorkoutDay>(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        split: {
            type: String,
            trim: true,
            maxlength: 100
        },
        muscleGroups: {
            type: [String],
            enum: Object.values(MuscleGroup),
            default: []
        },
        exercises: {
            type: [workoutExerciseSchema],
            default: []
        },
        cardio: {
            type: cardioRoutineSchema
        }
    }
);


// ==================== WEEKDAY ASSIGNMENT ====================

const weekdayAssignmentSchema = new Schema<IWeekdayAssignment>(
    {
        weekday: {
            type: Number,
            required: true,
            min: 0,
            max: 6,
            validate: Number.isInteger
        },
        workoutDayId: {
            type: Schema.Types.ObjectId,
            required: true
        }
    },
    { _id: false }
);


// ==================== WORKOUT SCHEDULE ====================

const workoutScheduleSchema = new Schema<IWorkoutSchedule>(
    {
        mode: {
            type: String,
            enum: Object.values(WorkoutScheduleMode),
            required: true,
            default: WorkoutScheduleMode.ROTATION
        },
        weekdays: {
            type: [weekdayAssignmentSchema],
            default: []
        },
        advanceOnSkip: {
            type: Boolean,
            default: false
        },
        paused: {
            type: Boolean,
            default: false
        }
    },
    { _id: false }
);


// ==================== V2 WORKOUT PROGRAM ====================

export const workoutProgramSchema = new Schema<IWorkoutProgram>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1000
        },
        source: {
            type: String,
            enum: Object.values(WorkoutPlanSource),
            default: WorkoutPlanSource.MANUAL,
            required: true
        },
        templateId: {
            type: String,
            trim: true
        },
        templateVersion: {
            type: Number,
            min: 1,
            validate: Number.isInteger
        },
        days: {
            type: [workoutDaySchema],
            default: []
        },
        schedule: {
            type: workoutScheduleSchema,
            required: true,
            default: () => ({
                mode: WorkoutScheduleMode.ROTATION
            })
        },
        isDraft: {
            type: Boolean,
            default: true
        },
        isArchived: {
            type: Boolean,
            default: false
        },
        schemaVersion: {
            type: Number,
            default: 2,
            enum: [2],
            immutable: true
        },
        legacyDayIds: {
            type: [Schema.Types.ObjectId],
            default: undefined,
            immutable: true
        }
    },
    {
        timestamps: true,
        versionKey: "version",
        optimisticConcurrency: true,
        autoCreate: false,
        autoIndex: false
    }
);


// ==================== PROGRAM VALIDATION ====================

workoutProgramSchema.pre("validate", function () {
    const days = this.days ?? [];

    const dayIds = new Set(
        days.map(day => String(day._id))
    );

    // Workout days must have unique identifiers.
    if (dayIds.size !== days.length) {
        this.invalidate(
            "days",
            "Duplicate workout day IDs"
        );
    }

    // Saved programs must contain usable workout days.
    if (!this.isDraft) {
        if (days.length === 0) {
            this.invalidate(
                "days",
                "At least one workout day is required"
            );
        }

        for (const day of days) {
            if (
                !day.exercises.length &&
                !day.cardio?.options.length
            ) {
                this.invalidate(
                    "days",
                    "Each workout day must contain exercises or cardio"
                );
            }
        }
    }

    if (!this.schedule) return;

    const assignments = this.schedule.weekdays ?? [];

    if (
        this.schedule.mode === WorkoutScheduleMode.FIXED_WEEKLY
    ) {
        if (!this.isDraft && assignments.length === 0) {
            this.invalidate(
                "schedule.weekdays",
                "Fixed weekly schedules require weekday assignments"
            );
        }

        const weekdays = new Set<number>();

        for (const assignment of assignments) {
            if (weekdays.has(assignment.weekday)) {
                this.invalidate(
                    "schedule.weekdays",
                    "Duplicate weekday assignment"
                );
            }

            weekdays.add(assignment.weekday);

            if (!dayIds.has(String(assignment.workoutDayId))) {
                this.invalidate(
                    "schedule.weekdays",
                    "Assigned workout day does not exist"
                );
            }
        }
    } else if (assignments.length > 0) {
        this.invalidate(
            "schedule.weekdays",
            "Weekday assignments require fixed weekly scheduling"
        );
    }
});


// ==================== PROGRAM INDEXES ====================

// Retrieve user-owned workout programs efficiently.
workoutProgramSchema.index(
    { userId: 1, updatedAt: -1 },
    {
        name: "user_workout_programs"
    }
);


// ==================== LEGACY WORKOUT PLAN ====================

const workoutPlanSchema = new Schema<IWorkoutPlan>(
    {
        archived: Boolean,
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        split: {
            type: String,
            trim: true,
            maxlength: 100,
            required: true
        },
        day: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger
        },
        exercises: {
            type: [workoutExerciseSchema],
            required: true,
            validate: {
                validator: (exercises: IWorkoutExercise[]) =>
                    exercises.length > 0,
                message: "At least one exercise is required"
            }
        },
        cardio: {
            type: cardioRoutineSchema,
            required: false
        },
        schemaVersion: {
            type: Number
        }
    },
    {
        timestamps: true
    }
);


// ==================== LEGACY INDEXES ====================

// Enforce unique day numbers only for legacy workout plans.
// V2 programs have no top-level day field.
workoutPlanSchema.index(
    { userId: 1, day: 1 },
    {
        unique: true,
        name: "unique_user_legacy_workout_day",
        partialFilterExpression: {
            day: { $type: "number" }
        }
    }
);


// ==================== MODELS ====================

// Both models share the existing workoutplans collection.
export const WorkoutProgram = mongoose.model<IWorkoutProgram>(
    "WorkoutProgram",
    workoutProgramSchema,
    "workoutplans"
);

const WorkoutPlan = mongoose.model<IWorkoutPlan>(
    "WorkoutPlan",
    workoutPlanSchema
);

export default WorkoutPlan;