import User from "../models/user.model.ts";

import {
    UserRole,
    UserStatus
} from "../types/user.types.ts";

import type {
    GoogleIdentity
} from "./googleOAuth.service.ts";


// ==================== FIND OR REGISTER USER ====================

export const findOrCreateGoogleUser = async (
    identity: GoogleIdentity
) => {

    const normalizedEmail = identity.email
        .trim()
        .toLowerCase();

    const now = new Date();

    // Find existing Google account
    const existingUser = await User.findOne({
        googleId: identity.googleId
    });

    // ==================== EXISTING USER ====================

    if (existingUser) {

        if (existingUser.status !== UserStatus.ACTIVE) {
            throw new Error("Account is not active");
        }

        existingUser.lastLoginAt = now;

        await existingUser.save();

        return {
            user: existingUser,
            isNewUser: false
        };
    }

    // ==================== DUPLICATE EMAIL CHECK ====================

    const emailExists = await User.exists({
        normalizedEmail
    });

    if (emailExists) {
        throw new Error(
            "Email is associated with another account"
        );
    }

    // ==================== NEW USER ====================

    try {

        const user = await User.create({
            googleId: identity.googleId,
            name: identity.name,
            email: identity.email,
            normalizedEmail,
            avatarUrl: identity.avatarUrl,

            role: UserRole.USER,
            status: UserStatus.ACTIVE,

            emailVerifiedAt: now,
            lastLoginAt: now
        });

        return {
            user,
            isNewUser: true
        };

    } catch (error) {

        // Handle concurrent registration attempts
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === 11000
        ) {

            const user = await User.findOne({
                googleId: identity.googleId
            });

            if (!user) {
                throw new Error(
                    "Account identity conflict"
                );
            }

            if (user.status !== UserStatus.ACTIVE) {
                throw new Error("Account is not active");
            }

            user.lastLoginAt = now;

            await user.save();

            return {
                user,
                isNewUser: false
            };
        }

        throw error;
    }
};