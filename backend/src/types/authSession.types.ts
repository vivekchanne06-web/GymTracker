import type { Types } from "mongoose";

export interface IAuthSession {
    userId: Types.ObjectId;
    tokenHash: string;

    userAgent?: string;
    deviceName?: string;

    lastSeenAt: Date;
    expiresAt: Date;
    revokedAt?: Date;

    createdAt?: Date;
    updatedAt?: Date;
}