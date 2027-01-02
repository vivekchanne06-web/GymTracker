import { emailAllowed, restricted, notice } from "../config/testers.ts";
import { randomBytes } from "node:crypto";
import { Types, isObjectIdOrHexString } from "mongoose";

import AuthSession from "../models/authSession.model.ts";
import User from "../models/user.model.ts";

import { SESSION_CONFIG } from "../config/session.ts";
import { hashToken } from "../utils/oauthSecurity.ts";
import { UserStatus } from "../types/user.types.ts";


// ==================== CREATE SESSION ====================

export const createAuthSession = async (
    userId: Types.ObjectId,
    userAgent?: string
) => {

    const token = randomBytes(
        SESSION_CONFIG.tokenBytes
    ).toString("base64url");

    const tokenHash = hashToken(token);

    const now = new Date();

    const expiresAt = new Date(
        now.getTime() + SESSION_CONFIG.duration
    );

    const session = await AuthSession.create({
        userId,
        tokenHash,
        userAgent: userAgent?.slice(0, 1024),
        lastSeenAt: now,
        expiresAt
    });

    return {
        sessionId: session._id.toString(),
        token,
        expiresAt
    };
};


// ==================== VALIDATE SESSION ====================

export const validateAuthSession = async (
    token: string
) => {

    // Validate token format
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
        return null;
    }

    const now = new Date();
    const tokenHash = hashToken(token);

    // Find an active, unexpired session
    const session = await AuthSession.findOne({
        tokenHash,
        revokedAt: null,
        expiresAt: {
            $gt: now
        }
    });

    if (!session || !(session.lastSeenAt.getTime() > now.getTime() - SESSION_CONFIG.idle)) {
        return null;
    }

    // Verify account status
    const user = await User.findOne({
        _id: session.userId,
        status: UserStatus.ACTIVE
    });

    if (!user || !emailAllowed(user.email) || (restricted() && user.testerNotice !== notice)) {
        return null;
    }

    // Update activity only when necessary
    const activityThreshold = new Date(
        now.getTime() -
        SESSION_CONFIG.lastSeenUpdateInterval
    );

    if (session.lastSeenAt < activityThreshold) {

        await AuthSession.updateOne(
            {
                _id: session._id,
                userId: session.userId,
                revokedAt: null,
                expiresAt: { $gt: now },
                lastSeenAt: { $lt: activityThreshold }
            },
            {
                $max: {
                    lastSeenAt: now
                }
            }
        );
    }

    return {
        userId: user._id.toString(),
        sessionId: session._id.toString(),
        role: user.role,
        expiresAt: session.expiresAt
    };
};


// ==================== REVOKE SINGLE SESSION ====================

export const revokeAuthSession = async (
    userId: string,
    sessionId: string
): Promise<boolean> => {

    if (
        !isObjectIdOrHexString(userId) ||
        !isObjectIdOrHexString(sessionId)
    ) {
        return false;
    }

    const now = new Date();

    const result = await AuthSession.updateOne(
        {
            _id: sessionId,
            userId,
            revokedAt: null,
            expiresAt: { $gt: now }
        },
        {
            $set: {
                revokedAt: now
            }
        }
    );

    return result.modifiedCount > 0;
};


// ==================== REVOKE ALL SESSIONS ====================

export const listAuthSessions = (userId: string) =>
    AuthSession.find({ userId, revokedAt: null, lastSeenAt: { $gt: new Date(Date.now() - SESSION_CONFIG.idle) }, expiresAt: { $gt: new Date() } })
        .select("userAgent lastSeenAt createdAt expiresAt")
        .sort({ lastSeenAt: -1 }).lean();

export const revokeAllAuthSessions = async (userId: string, exceptId?: string) => {
    const now = new Date();
    const result = await AuthSession.updateMany({
        userId,
        ...(exceptId && { _id: { $ne: exceptId } }),
        revokedAt: null,
        expiresAt: { $gt: now }
    }, { $set: { revokedAt: now } });
    return result.modifiedCount;
};

export const rotateAuthSession = async (
    userId: Types.ObjectId,
    previousToken?: string | null,
    userAgent?: string
) => {

    // Verify account status before creating a session
    const user = await User.exists({
        _id: userId,
        status: UserStatus.ACTIVE
    });

    if (!user) {
        throw new Error("Account is not active");
    }

    // Revoke the previous browser session
    if (
        previousToken &&
        /^[A-Za-z0-9_-]{43}$/.test(previousToken)
    ) {

        await AuthSession.updateOne(
            {
                userId,
                tokenHash: hashToken(previousToken),
                revokedAt: null,
                expiresAt: { $gt: new Date() }
            },
            {
                $set: {
                    revokedAt: new Date()
                }
            }
        );
    }

    // Generate a completely new session
    return createAuthSession(userId, userAgent);
};