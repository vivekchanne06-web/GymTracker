import mongoose, { Schema } from "mongoose";

import {
    UserRole,
    UserStatus,
    type IUser
} from "../types/user.types.ts";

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