import { operation } from "../utils/workoutOperation.ts";
import mongoose, { Schema } from "mongoose";

import { MuscleGroup, Equipment, ExerciseType, TrackingType } from "../types/exercise.types.ts";

import {
    CardioType,
    CardioIntensity
} from "../types/workoutPlan.types.ts";

import {
    WorkoutStatus,
    WorkoutSkipAction,
    WorkoutStartMode,
    CalorieSource,
    WorkoutSetType,
    WorkoutSetStatus,
    WorkoutLoadBasis,
    scheduledWorkoutStatuses,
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

const cardioMetrics = {
    speed: { type: Number, min: 0 },
    incline: { type: Number, min: 0 },
    distance: { type: Number, min: 0 },
    resistance: { type: Number, min: 0 },
    calories: { type: Number, min: 0 },
    calorieSource: { type: String, enum: Object.values(CalorieSource) }
};

const exerciseMetadata = {
    primaryMuscles: { type: [String], enum: Object.values(MuscleGroup), default: undefined },
    secondaryMuscles: { type: [String], enum: Object.values(MuscleGroup), default: undefined },
    exerciseType: { type: String, enum: Object.values(ExerciseType) },
    equipment: { type: String, enum: Object.values(Equipment) }
};

const sideSchema = new Schema({
    reps: { type: Number, min: 0 },
    durationSeconds: { type: Number, min: 0 },
    weight: { type: Number, min: 0 }
}, { _id: false });

const workoutSetSchema = new Schema<IWorkoutSet>(
    {
        setId: Schema.Types.ObjectId,
        setNumber: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger
        },
        plannedSetNumber: { type: Number, min: 1, validate: Number.isInteger },
        setType: { type: String, enum: Object.values(WorkoutSetType) },
        status: { type: String, enum: Object.values(WorkoutSetStatus) },
        rpe: { type: Number, min: 0, max: 10 },
        rir: { type: Number, min: 0, validate: Number.isSafeInteger },
        actualRestSeconds: { type: Number, min: 0 },
        notes: { type: String, trim: true, maxlength: 2000 },
        completedAt: Date,
        weight: {
            type: Number,
            min: 0
        },
        loadBasis: { type: String, enum: Object.values(WorkoutLoadBasis) },
        loadUnit: { type: String, enum: ["kg", "lb"] },
        implementCount: { type: Number, enum: [1, 2] },
        equipmentWeight: { type: Number, min: 0 },
        left: sideSchema,
        right: sideSchema,
        reps: {
            type: Number,
            min: 0,
            validate: Number.isInteger
        },
        durationSeconds: {
            type: Number,
            min: 0
        },
        bodyweight: { type: Number, min: Number.MIN_VALUE },
        additionalWeight: { type: Number, min: 0 },
        assistanceWeight: { type: Number, min: 0 },
        assistanceLevel: { type: Number, min: 0 },
        band: { type: String, trim: true, maxlength: 80 },
        ...cardioMetrics,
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
        equipmentContextId: { type: String, match: /^[A-Za-z0-9_-]{1,64}$/ },
        exerciseId: Schema.Types.ObjectId,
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
        plannedSlotIndex: { type: Number, min: 0 },
        plannedExerciseSlug: String,
        replacedExerciseSlug: String,
        replacedExerciseId: Schema.Types.ObjectId,
        replacementReason: { type: String, maxlength: 500, trim: true },
        plannedRestSeconds: { type: Number, min: 0, max: 3600 },
        trackingType: {
            type: String,
            enum: Object.values(TrackingType),
            required: true
        },
        ...exerciseMetadata,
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
        ...cardioMetrics,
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
            },
            ...exerciseMetadata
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

const rating = { type: Number, min: 1, max: 5 };
const feedbackSchema = new Schema({
    difficulty: rating,
    energy: rating,
    fatigue: rating,
    completionPercent: { type: Number, min: 0, max: 100 },
    notes: { type: String, maxlength: 2000 },
    discomfort: {
        type: [new Schema({
            exerciseSlug: { type: String, required: true },
            severity: { type: Number, required: true, min: 0, max: 10 },
            notes: { type: String, maxlength: 500 }
        }, { _id: false })],
        default: undefined
    }
}, { _id: false });

const correctionSchema = new Schema({
    at: { type: Date, required: true },
    version: { type: Number, required: true },
    exerciseIndex: Number,
    setNumber: Number,
    setId: Schema.Types.ObjectId,
    fields: [String],
    previous: Schema.Types.Mixed
}, { _id: false });

const setRequestSchema = new Schema({
    key: { type: String, required: true },
    signature: { type: String, required: true }
}, { _id: false });

const workoutSessionSchema = new Schema<IWorkoutSession>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        correctedDurationSeconds: { type: Number, min: 0 },
        localDate: String,
        scheduledDate: { type: String, validate: isLocalDate, immutable: true },
        startMode: { type: String, enum: Object.values(WorkoutStartMode), immutable: true },
        startRequestKey: { type: String, select: false, immutable: true },
        startRequestSignature: { type: String, select: false, immutable: true },
        feedback: feedbackSchema,
        corrections: { type: [correctionSchema], default: undefined },
        receipts: { type: [new Schema({ id: String, signature: String }, { _id: false })], default: undefined, select: false },
        setRequests: { type: [setRequestSchema], default: undefined, select: false },

        planName: String,

        workoutPlanId: {
            type: Schema.Types.ObjectId,
            ref: "WorkoutPlan"
        },
        planSnapshot: {
            type: workoutPlanSnapshotSchema,
            immutable: true
        },

        // Private server-derived reference; no target or actual metrics copied.
        aiRecommendationLink: {
            type: new Schema({
                historyId: { type: Schema.Types.ObjectId, required: true, ref: "AIRecommendationHistory" },
                version: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
                decisionSequence: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
            }, { _id: false }),
            immutable: true, default: undefined,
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
        cancelledAt: Date,
        pausedAt: Date,
        resumedAt: Date,
        pausedDurationMs: { type: Number, min: 0 },
        pauseTransitionVersion: Number,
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
workoutSessionSchema.pre("save", function () {
    const op = operation.getStore();
    if (op) {
        if (String(this._id) !== op.workout || String(this.userId) !== op.owner ||
            (this.isNew ? -1 : this.__v) !== op.version ||
            this.receipts?.some(item => item.id === op.id)) throw new Error("Workout version conflict");
        this.receipts ??= [];
        this.receipts.push({ id: op.id, signature: op.signature });
    }
    if (mongoose.mongo.BSON.calculateObjectSize(this.toObject()) > 15 * 1024 * 1024) {
        throw new Error("Workout storage limit reached");
    }
});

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


// Extra workouts share the attendance date without claiming the scheduled workout.
workoutSessionSchema.index(
    { userId: 1, scheduledDate: 1 },
    {
        name: "unique_user_scheduled_date",
        unique: true,
        partialFilterExpression: {
            scheduledDate: { $type: "string" },
            status: { $in: scheduledWorkoutStatuses }
        }
    }
);

workoutSessionSchema.index(
    { userId: 1, startRequestKey: 1 },
    {
        name: "unique_user_workout_start_request",
        unique: true,
        partialFilterExpression: { startRequestKey: { $type: "string" } }
    }
);


const WorkoutSession = mongoose.model<IWorkoutSession>(
    "WorkoutSession",
    workoutSessionSchema
);

export default WorkoutSession;
