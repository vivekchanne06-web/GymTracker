import mongoose, { Schema } from "mongoose";
import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType, ExerciseCategory, MovementPattern, Difficulty,
    type IExercise
} from "../types/exercise.types.ts";

export const exerciseFields = {
    aliases: { type: [String], default: undefined },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        immutable: true,
        trim: true
    },
    primaryMuscles: {
        type: [String],
        enum: Object.values(MuscleGroup),
        required: true,
        validate: {
            validator: (muscles: string[]) => muscles.length > 0,
            message: "At least one primary muscle is required"
        }
    },
    secondaryMuscles: {
        type: [String],
        enum: Object.values(MuscleGroup),
        default: []
    },
    equipment: {
        type: String,
        enum: Object.values(Equipment),
        required: true
    },
    exerciseType: {
        type: String,
        enum: Object.values(ExerciseType),
        required: true
    },
    trackingType: {
        type: String,
        enum: Object.values(TrackingType),
        required: true
    },
    category: { type: String, enum: Object.values(ExerciseCategory) },
    movementPattern: { type: String, enum: Object.values(MovementPattern) },
    difficulty: { type: String, enum: Object.values(Difficulty) },
    instructions: { type: [String], default: [] },
    perSide: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    alternatives: {
        type: [String],
        default: []
    }
};

const exerciseSchema = new Schema<IExercise>(exerciseFields, { timestamps: true });

const Exercise = mongoose.model<IExercise>("Exercise", exerciseSchema);

export default Exercise;
