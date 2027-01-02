import mongoose, { Schema } from "mongoose";

import {
    UserRole,
    UserStatus,
    type IUser, type AIRecommendationConsent
} from "../types/user.types.ts";

import { isStoredAIConsent } from "../services/ai/consent.policy.ts";

const aiConsentSchema = new Schema<AIRecommendationConsent>({
    revision: { type: Number, required: true, min: 1, max: Number.MAX_SAFE_INTEGER, validate: Number.isSafeInteger },
    disclosureVersion: { type: String, default: null, match: /^[a-zA-Z0-9_-]{1,80}$/ },
    grantedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
}, { _id: false, strict: "throw" });

const userSchema = new Schema<IUser>(
    {
        googleId: {
            type: String,
            required: true,
            unique: true,
            immutable: true
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        email: {
            type: String,
            required: true,
            trim: true,
            maxlength: 254
        },
        normalizedEmail: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
            maxlength: 254
        },
        avatarUrl: {
            type: String,
            trim: true,
            maxlength: 2048
        },
        role: {
            type: String,
            enum: Object.values(UserRole),
            default: UserRole.USER,
            required: true
        },
        status: {
            type: String,
            enum: Object.values(UserStatus),
            default: UserStatus.ACTIVE,
            required: true
        },
        activityGoals: {
            type: new Schema({ steps: Number, distanceMeters: Number, activeMinutes: Number }, { _id: false }),
            select: false,
        },
        // Absence is disabled. Do not load consent during ordinary auth lookups.
        aiRecommendationConsent: {
            type: aiConsentSchema, default: undefined, select: false, validate: isStoredAIConsent,
        },
        testerNotice: String,
        testerAcceptedAt: Date,
        emailVerifiedAt: {
            type: Date,
            required: true
        },
        lastLoginAt: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

userSchema.pre("validate", function () {
    if (this.email) {
        this.normalizedEmail = this.email.trim().toLowerCase();
    }
});

const User = mongoose.model<IUser>("User", userSchema);

export default User;