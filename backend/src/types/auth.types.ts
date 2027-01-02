import type { UserRole } from "./user.types.ts";

export interface AuthContext {
    userId: string;
    sessionId: string;
    role: UserRole;
    expiresAt: Date;
}