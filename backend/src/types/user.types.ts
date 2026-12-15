export enum UserRole {
    USER = "user",
    ADMIN = "admin"
}

export enum UserStatus {
    ACTIVE = "active",
    SUSPENDED = "suspended",
    PENDING_DELETION = "pendingDeletion"
}

export interface IUser {
    googleId: string;
    name: string;
    email: string;
    normalizedEmail: string;
    avatarUrl?: string;

    role: UserRole;
    status: UserStatus;

    emailVerifiedAt: Date;
    lastLoginAt?: Date;

    createdAt?: Date;
    updatedAt?: Date;
}