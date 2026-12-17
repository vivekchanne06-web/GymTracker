import type {
    Request,
    Response,
    NextFunction
} from "express";

import { UserRole } from "../types/user.types.ts";

export const requireRole = (...allowedRoles: UserRole[]) => {

    return (
        req: Request,
        res: Response,
        next: NextFunction
    ): void => {

        if (!req.auth) {
            res.status(401).json({
                success: false,
                message: "Authentication required"
            });
            return;
        }

        if (!allowedRoles.includes(req.auth.role)) {
            res.status(403).json({
                success: false,
                message: "Insufficient permissions"
            });
            return;
        }

        next();
    };
};