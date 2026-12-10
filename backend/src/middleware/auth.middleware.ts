import type { RequestHandler } from "express";

import {
    createHash,
    timingSafeEqual
} from "node:crypto";


// Convert tokens into fixed-length hashes
const hashToken = (token: string) => {
    return createHash("sha256")
        .update(token)
        .digest();
};


// Create single-user authentication middleware
export const createAuthMiddleware = (): RequestHandler => {

    const isProduction = process.env.NODE_ENV === "production";

    const authDisabled =
        process.env.GYM_AUTH_DISABLED === "true";

    const accessToken = process.env.GYM_ACCESS_TOKEN;

    // Allow authentication bypass only during development
    if (authDisabled) {

        if (isProduction) {
            throw new Error(
                "Authentication cannot be disabled in production"
            );
        }

        return (req, res, next) => {
            next();
        };
    }

    // Require a sufficiently long access token
    if (!accessToken || accessToken.length < 32) {
        throw new Error(
            "GYM_ACCESS_TOKEN must contain at least 32 characters"
        );
    }

    const expectedHash = hashToken(accessToken);

    return (req, res, next) => {

        const authorization = req.get("authorization");

        const match = authorization?.match(
            /^Bearer ([^\s]+)$/i
        );

        const token = match?.[1];

        // Reject missing or invalid authorization header
        if (!token) {
            res.status(401).json({
                success: false,
                message: "Authentication required"
            });

            return;
        }

        // Securely compare the provided access token
        const isValid = timingSafeEqual(
            hashToken(token),
            expectedHash
        );

        if (!isValid) {
            res.status(401).json({
                success: false,
                message: "Invalid access token"
            });

            return;
        }

        next();
    };
};