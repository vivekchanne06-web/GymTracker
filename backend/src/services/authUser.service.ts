import { restricted, adult, emailAllowed, notice } from "../config/testers.ts";
import DailyActivity from "../models/dailyActivity.model.ts";
import { Entry, Usage } from "./coach/storage.ts";
import AIRecommendationHistory from "../models/aiRecommendation.model.ts";
import CustomExercise from "../models/customExercise.model.ts";
import AuthSession from "../models/authSession.model.ts";
import Profile from "../models/profile.model.ts";
import BodyMeasurement from "../models/bodyMeasurement.model.ts";
import WorkoutPlan from "../models/workoutPlan.model.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import type { AuthContext } from "../types/auth.types.ts";
import User from "../models/user.model.ts";

import {
    UserStatus
} from "../types/user.types.ts";

import type {
    GoogleIdentity
} from "./googleOAuth.service.ts";


// ==================== FIND OR REGISTER USER ====================

export const findOrCreateGoogleUser = async (identity: GoogleIdentity) => {
    if (!emailAllowed(identity.email)) throw new Error("Account is not active");
    const now = new Date();
    const acceptance = restricted() ? { testerNotice: notice, testerAcceptedAt: now } : {};
    const filter = { googleId: identity.googleId };
    let user = await User.findOne(filter);
    if (!user) {
        try {
            // The UI uses initials. Do not persist an unused Google photo URL on new accounts.
            const { googleId, email, name } = identity;
            user = await User.create({ googleId, email, name, ...acceptance, emailVerifiedAt: now, lastLoginAt: now });
            return { user, isNewUser: true };
        } catch (error) {
            if (!(error instanceof Error && "code" in error && error.code === 11000)) throw error;
            // Another callback may have registered this subject. Never link by email.
            user = await User.findOne(filter);
            if (!user) throw new Error("Account identity conflict");
        }
    }
    if (user.status === UserStatus.PENDING_DELETION) {
        await finishDeletion(String(user._id));
        throw new Error("Account deletion completed");
    }
    if (user.status !== UserStatus.ACTIVE) throw new Error("Account is not active");
    if (!emailAllowed(user.email)) throw new Error("Account is not active");
    Object.assign(user, acceptance);
    user.lastLoginAt = now;
    await user.save();
    return { user, isNewUser: false };
};

export const getAccount = async (userId: string, includeAIConsent = false) => {
    const [user, profile] = await Promise.all([
        User.findOne({ _id: userId, status: UserStatus.ACTIVE })
            .select("name email avatarUrl role createdAt lastLoginAt" + (includeAIConsent ? " +aiRecommendationConsent activityGoals testerNotice testerAcceptedAt" : "")).lean(),
        Profile.findOne({ userId }).select("onboardingCompleted dateOfBirth").lean()
    ]);
    return { ...user, onboardingCompleted: !!profile?.onboardingCompleted && (!restricted() || adult(profile.dateOfBirth)) };
};

export const deleteAccount = async ({ userId, sessionId }: AuthContext) => {
    const recent = await AuthSession.exists({
        _id: sessionId, userId, revokedAt: null, expiresAt: { $gt: new Date() },
        createdAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) }
    });
    if (!recent) throw new Error("Sign in again before deleting your account");

    // Fail closed even on a standalone MongoDB server without transactions.
    const result = await User.updateOne(
        { _id: userId, status: UserStatus.ACTIVE },
        { $set: { status: UserStatus.PENDING_DELETION } }
    );
    if (!result.modifiedCount) throw new Error("Account is not active");
    await finishDeletion(userId);
};

// A verified sign-in can finish an interrupted, already-confirmed deletion.
async function finishDeletion(userId: string) {
    await AuthSession.deleteMany({ userId });
    await DailyActivity.deleteMany({ userId });
    await Entry.deleteMany({ userId });
    await Usage.deleteOne({ _id: String(userId) });
    await AIRecommendationHistory.deleteMany({ userId });
    await WorkoutSession.deleteMany({ userId });
    await WorkoutPlan.deleteMany({ userId });
    await CustomExercise.deleteMany({ userId });
    await BodyMeasurement.deleteMany({ userId });
    await Profile.deleteOne({ userId });
    await User.deleteOne({ _id: userId, status: UserStatus.PENDING_DELETION });
}

// Only confirmed, interrupted requests have this status. Retry without requiring a new sign-in.
export async function resumePendingDeletions() {
    const pending = User.find({ status: UserStatus.PENDING_DELETION }).select("_id").lean().cursor();
    for await (const account of pending) {
        await finishDeletion(String(account._id));
    }
}
