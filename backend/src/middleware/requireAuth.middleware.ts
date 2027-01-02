import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    validateAuthSession
} from "../services/authSession.service.ts";

import {
    getSessionCookie,
    clearSessionCookie
} from "../utils/authCookies.ts";

export const requireAuth = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {

    try {

        const token = getSessionCookie(req);

        if (!token) {
            res.status(401).json({
                success: false,
                message: "Authentication required"
            });
            return;
        }

        const session = await validateAuthSession(token);

        if (!session) {
            clearSessionCookie(res);

            res.status(401).json({
                success: false,
                message: "Invalid or expired session"
            });
            return;
        }

        const expectedOwner = req.headers?.["x-workout-owner"];
        if (expectedOwner && expectedOwner !== session.userId) {
            res.status(401).json({ success: false, message: "Account changed" });
            return;
        }
        req.auth = session;

        next();

    } catch (error) {
        next(error);
    }
};