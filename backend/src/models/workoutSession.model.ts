import mongoose, { Schema } from "mongoose";

import { TrackingType } from "../types/exercise.types.ts";

import {
    CardioType,
    CardioIntensity
} from "../types/workoutPlan.types.ts";

import {
    WorkoutStatus,
    WorkoutSkipAction,
    type IWorkoutSet,
    type IWorkoutSessionExercise,
    type ICardioSession,
    type IWorkoutSession
} from "../types/workoutSession.types.ts";

import { isLocalDate } from "../utils/workoutDate.ts";
import { workoutDaySchema } from "./workoutPlan.model.ts";

import type {
    IWorkoutSnapshotExerciseMetadata,
    IWorkoutPlanSnapshot
} from "../types/workoutSession.types.ts";

const workoutSetSchema = new Schema<IWorkoutSet>(
    {
        setNumber: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger
        },
        weight: {
            type: Number,
            min: 0
        },
        reps: {
            type: Number,
            min: 0,
            validate: Number.isInteger
        },
        durationSeconds: {
            type: Number,
            min: 0
        },
        distance: {
            type: Number,
            min: 0
        },
        resistance: {
            type: Number,
            min: 0
        },
        completed: {
            type: Boolean,
            default: false
        },
        isWarmup: {
            type: Boolean,
            default: false
        }
    },
    { _id: false }
);


const sessionExerciseSchema = new Schema<IWorkoutSessionExercise>(
    {
        exerciseSlug: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },
        exerciseName: {
            type: String,
            trim: true,
            maxlength: 120
        },
        slotName: {
            type: String,
            trim: true
        },
        trackingType: {
            type: String,
            enum: Object.values(TrackingType),
            required: true
        },
        perSide: {
            type: Boolean,
            default: false
        },
        sets: {
            type: [workoutSetSchema],
            default: []
        },
        skipped: {
            type: Boolean,
            default: false
        },
        notes: {
            type: String,
            trim: true
        }
    },
    { _id: false }
);


const cardioSessionSchema = new Schema<ICardioSession>(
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
            required: true,
            min: 1 / 60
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
        },
        distance: {
            type: Number,
            min: 0
        },
        notes: {
            type: String,
            trim: true
        }
    },
    { _id: false }
);

const snapshotExerciseMetadataSchema =
    new Schema<IWorkoutSnapshotExerciseMetadata>(
        {
            exerciseSlug: {
                type: String,
                required: true
            },
            exerciseName: {
                type: String,
                required: true
            },
            trackingType: {
                type: String,
                enum: Object.values(TrackingType),
                required: true
            }
        },
        { _id: false }
    );

const workoutPlanSnapshotSchema =
    new Schema<IWorkoutPlanSnapshot>(
        {
            day: {
                type: workoutDaySchema,
                required: true
            },
            exerciseMetadata: {
                type: [snapshotExerciseMetadataSchema],
                default: []
            }
        },
        { _id: false }
    );

const workoutSessionSchema = new Schema<IWorkoutSession>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        localDate: String,

        planName: String,

        workoutPlanId: {
            type: Schema.Types.ObjectId,
            ref: "WorkoutPlan"
        },
        planSnapshot: {
            type: workoutPlanSnapshotSchema,
            immutable: true
        },

        // Phase 04 scheduling metadata
        workoutDayId: {
            type: Schema.Types.ObjectId
        },
        planVersion: {
            type: Number,
            min: 0,
            validate: Number.isInteger
        },
        timezone: {
            type: String
        },
        skipAction: {
            type: String,
            enum: Object.values(WorkoutSkipAction)
        },
        advancesRotation: {
            type: Boolean
        },
        rescheduledTo: {
            type: String,
            validate: isLocalDate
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
        status: {
            type: String,
            enum: Object.values(WorkoutStatus),
            default: WorkoutStatus.IN_PROGRESS
        },
        exercises: {
            type: [sessionExerciseSchema],
            default: []
        },
        cardio: {
            type: [cardioSessionSchema],
            default: []
        },
        startedAt: {
            type: Date,
            default: Date.now
        },
        completedAt: {
            type: Date
        },
        notes: {
            type: String,
            trim: true
        },
        skipReason: {
            type: String,
            trim: true
        }
    },
    {
        timestamps: true,
        optimisticConcurrency: true
    }
);


// Ensure a user has only one active workout.
workoutSessionSchema.index(
    { userId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: WorkoutStatus.IN_PROGRESS
        },
        name: "unique_user_active_workout"
    }
);


// User workout history.
workoutSessionSchema.index(
    { userId: 1, startedAt: -1 },
    {
        name: "user_workout_history"
    }
);


// User workout history by status.
workoutSessionSchema.index(
    { userId: 1, status: 1, completedAt: -1 },
    {
        name: "user_workout_status_history"
    }
);


// Prevent simultaneous starts and skips from recording the same day twice.
workoutSessionSchema.index(
    { userId: 1, localDate: 1 },
    {
        name: "unique_user_training_date",
        unique: true,
        partialFilterExpression: {
            localDate: { $type: "string" },
            status: {
                $in: [
                    WorkoutStatus.IN_PROGRESS,
                    WorkoutStatus.COMPLETED,
                    WorkoutStatus.SKIPPED
                ]
            }
        }
    }
);


const WorkoutSession = mongoose.model<IWorkoutSession>(
    "WorkoutSession",
    workoutSessionSchema
);

export default WorkoutSession;