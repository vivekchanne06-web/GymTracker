import mongoose, { Schema } from "mongoose";
import {
    MuscleGroup,
    Equipment,
    ExerciseType,
    TrackingType,
    type IExercise
} from "../types/exercise.types.ts";

const exerciseSchema = new Schema<IExercise>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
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
        alternatives: {
            type: [String],
            default: []
        }
    },
    {
        timestamps: true
    }
);

const Exercise = mongoose.model<IExercise>("Exercise", exerciseSchema);

export default Exercise;