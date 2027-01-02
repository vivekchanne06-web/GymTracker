import mongoose, { Schema } from "mongoose";

import {
    FitnessGoal,
    Gender,
    type IProfile, type PreviousStrengthEntry
} from "../types/profile.types.ts";

import { Equipment, ExerciseType, TrackingType } from "../types/exercise.types.ts";
import { WorkoutLoadBasis } from "../types/workoutSession.types.ts";
import { isLocalDate } from "../utils/workoutDate.ts";
import { MAX_PREVIOUS_STRENGTH_ENTRIES, previousStrengthBounds } from "../validators/previousStrength.validator.ts";

const bounded = (key: keyof typeof previousStrengthBounds) => ({
    type: Number, min: previousStrengthBounds[key][0], max: previousStrengthBounds[key][1]
});
const previousStrengthSchema = new Schema<PreviousStrengthEntry>({
    exerciseSlug: { type: String, required: true, maxlength: 150, match: /^[a-z0-9][a-z0-9_-]{0,149}$/ },
    source: { type: String, required: true, enum: ["self-reported"] },
    trackingType: { type: String, required: true, enum: Object.values(TrackingType) },
    equipment: { type: String, required: true, enum: Object.values(Equipment) },
    exerciseType: { type: String, required: true, enum: Object.values(ExerciseType) },
    perSide: { type: Boolean, required: true },
    performedOn: { type: String, validate: isLocalDate },
    weight: bounded("weight"),
    loadUnit: { type: String, enum: ["kg", "lb"] },
    loadBasis: { type: String, enum: Object.values(WorkoutLoadBasis) },
    reps: { ...bounded("reps"), validate: Number.isInteger },
    durationSeconds: bounded("durationSeconds"),
    distanceKm: bounded("distanceKm"),
    resistance: bounded("resistance"),
}, { _id: false, strict: "throw" });

const profileSchema = new Schema<IProfile>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            unique: true
        },
        scheduleHistory: {
            type:[new Schema({
                recordedAt:Date,effectiveDate:String,timezone:String,restDays:[Number],target:Number,
                programId:Schema.Types.ObjectId,version:Number,mode:String,weekdays:[Number],paused:Boolean
            },{_id:false})],
            select:false,default:undefined
        },
        // Drafts may contain just preferences. Completion requires the core profile.
        name: { type: String, trim: true, maxlength: 100 },
        dateOfBirth: Date,
        gender: { type: String, enum: Object.values(Gender) },
        height: { type: Number, min: 1, max: 300 },
        lifestyle: { type: String, trim: true, maxlength: 500 },
        activityLevel: { type: String, trim: true, maxlength: 80 },
        trainingExperience: { type: String, trim: true, maxlength: 100 },
        availableEquipment: [String],
        trainingPreferences: { type: String, trim: true, maxlength: 1000 },
        existingRoutine: { type: String, trim: true, maxlength: 2000 },
        previousStrength: { type: String, trim: true, maxlength: 2000 },
        previousStrengthEntries: {
            type: [previousStrengthSchema], default: undefined,
            validate: (entries: PreviousStrengthEntry[]) =>
                entries.length <= MAX_PREVIOUS_STRENGTH_ENTRIES &&
                new Set(entries.map(e => e.exerciseSlug)).size === entries.length
        },
        onboardingCompleted: { type: Boolean, default: false },
        setupSections: { type: [String], default: undefined },
        preferences: {
            timezone: { type: String, default: "Asia/Kolkata" },
            units: { type: String, enum: ["metric", "imperial"], default: "metric" },
            restDays: [Number],
            defaultRestSeconds: { type: Number, min: 0, max: 3600, default: 90 },
            preferredSplit: { type: String, trim: true, maxlength: 100 },
            preferAiSplit: { type: Boolean, default: false },
            cardio: [String]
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
            default: 3,
            min: 1,
            max: 7,
            validate: Number.isInteger
        },
        trainingStartedAt: {
            type: Date
        },
        activeWorkoutPlanId: {
            type: Schema.Types.ObjectId,
            ref: "WorkoutProgram",
        },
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
