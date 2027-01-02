import mongoose, { Schema } from "mongoose";
import { measurementFields,type IBodyMeasurement } from "../types/bodyMeasurement.types.ts";

const bodyMeasurementSchema = new Schema<IBodyMeasurement>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        date: {
            type: Date,
            required: true,
            default: Date.now
        },
        weight: {
            type: Number,
            required: function(this: IBodyMeasurement) {
                return !measurementFields.some(field => field !== "weight" && Number.isFinite(this[field]));
            },
            min: 1
        },
        waist: {
            type: Number,
            min: 1
        },
        neck: {
            type: Number,
            min: 1
        },
        hip: {
            type: Number,
            min: 1
        },
        chest: {
            type: Number,
            min: 1
        },
        shoulders: {
            type: Number,
            min: 1
        },
        arms: {
            type: Number,
            min: 1
        },
        thighs: {
            type: Number,
            min: 1
        },
        calves: {
            type: Number,
            min: 1
        },
        bodyFatPercentage: {
            type: Number,
            min: 0,
            max: 100
        },
        notes: {
            type: String,
            trim: true
        }
    },
    {
        timestamps: true
    }
);

bodyMeasurementSchema.index(
    { userId: 1, date: -1 },
    {
        name: "user_body_measurement_history"
    }
);

const BodyMeasurement = mongoose.model<IBodyMeasurement>(
    "BodyMeasurement",
    bodyMeasurementSchema
);

export default BodyMeasurement;