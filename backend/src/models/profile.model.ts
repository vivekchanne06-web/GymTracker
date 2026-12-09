import mongoose, { Schema } from "mongoose";

import {
    FitnessGoal,
    Gender,
    type IProfile
} from "../types/profile.types.ts";

const profileSchema = new Schema<IProfile>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        dateOfBirth: {
            type: Date,
            required: true
        },
        gender: {
            type: String,
            enum: Object.values(Gender)
        },
        height: {
            type: Number,
            required: true,
            min: 1
        },
        fitnessGoals: {
            type: [String],
            enum: Object.values(FitnessGoal),
            default: []
        },
        targetWeight: {
            type: Number,
            min: 1
        },
        targetWaist: {
            type: Number,
            min: 1
        },
        trainingDaysPerWeek: {
            type: Number,
            default: 6,
            min: 1,
            max: 7,
            validate: Number.isInteger
        },
        trainingStartedAt: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

const Profile = mongoose.model<IProfile>(
    "Profile",
    profileSchema
);

export default Profile;