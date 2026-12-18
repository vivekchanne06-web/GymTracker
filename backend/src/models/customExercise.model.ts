import mongoose, { Schema } from "mongoose";
import { exerciseFields } from "./exercise.model.ts";
import type { ICustomExercise } from "../types/exercise.types.ts";

const customExerciseSchema = new Schema<ICustomExercise>({
    ...exerciseFields,
    userId: { type: Schema.Types.ObjectId, required: true, ref: "User", immutable: true },
    normalizedName: { type: String, required: true },
    isArchived: { type: Boolean, default: false }
}, { timestamps: true });

customExerciseSchema.index({ userId: 1, normalizedName: 1 }, {
    unique: true, partialFilterExpression: { isArchived: false }
});
customExerciseSchema.index({ userId: 1, isArchived: 1, name: 1 });

export default mongoose.model<ICustomExercise>("CustomExercise", customExerciseSchema);
