import mongoose, { Schema } from "mongoose";
import {
    CardioType,
    CardioIntensity,
    type IWorkoutExerciseOption,
    type IWorkoutExercise,
    type ICardioOption,
    type ICardioRoutine,
    type IWorkoutPlan
} from "../types/workoutPlan.types.ts";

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
        }
    },
    { _id: false }
);

const workoutExerciseSchema = new Schema<IWorkoutExercise>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        sets: {
            type: Number,
            max: 30,
            required: true,
            min: 1,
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
        }
    },
    { _id: false }
);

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
            min: 1,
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
        }
    },
    {
        timestamps: true
    }
);

workoutPlanSchema.index(
    { userId: 1, day: 1 },
    {
        unique: true,
        name: "unique_user_workout_day"
    }
);

const WorkoutPlan = mongoose.model<IWorkoutPlan>(
    "WorkoutPlan",
    workoutPlanSchema
);

export default WorkoutPlan;