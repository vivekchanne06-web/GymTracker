export enum UserRole {
    USER = "user",
    ADMIN = "admin"
}

export enum UserStatus {
    ACTIVE = "active",
    SUSPENDED = "suspended",
    PENDING_DELETION = "pendingDeletion"
}

// Latest explicit AI consent state. The revision is an optimistic concurrency
// token, distinct from the disclosure version. No fitness content is stored here.
export interface AIRecommendationConsent {
    revision: number;
    disclosureVersion: string | null;
    grantedAt: Date | null;
    revokedAt: Date | null;
}

export interface IUser {
    googleId: string;
    name: string;
    email: string;
    normalizedEmail: string;
    avatarUrl?: string;

    role: UserRole;
    status: UserStatus;

    activityGoals?: { steps?: number; distanceMeters?: number; activeMinutes?: number };
    aiRecommendationConsent?: AIRecommendationConsent;

    testerNotice?: string;
    testerAcceptedAt?: Date;
    emailVerifiedAt: Date;
    lastLoginAt?: Date;

    createdAt?: Date;
    updatedAt?: Date;
}