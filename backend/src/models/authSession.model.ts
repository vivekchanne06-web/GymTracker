import mongoose, { Schema } from "mongoose";

import type { IAuthSession } from "../types/authSession.types.ts";

const authSessionSchema = new Schema<IAuthSession>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        tokenHash: {
            type: String,
            required: true,
            unique: true,
            select: false,
            match: /^[a-f0-9]{64}$/
        },
        userAgent: {
            type: String,
            maxlength: 1024
        },
        deviceName: {
            type: String,
            trim: true,
            maxlength: 100
        },
        lastSeenAt: {
            type: Date,
            required: true,
            default: Date.now
        },
        expiresAt: {
            type: Date,
            required: true
        },
        revokedAt: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

// Automatically remove expired sessions
authSessionSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

// Efficient user session lookup
authSessionSchema.index({
    userId: 1,
    revokedAt: 1,
    expiresAt: 1
});

const AuthSession = mongoose.model<IAuthSession>(
    "AuthSession",
    authSessionSchema
);

export default AuthSession;