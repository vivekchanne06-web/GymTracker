import type { Request, Response } from "express";

import { getGoogleOAuthConfig } from "../config/googleOAuth.ts";

import {
    createOAuthTransaction,
    consumeOAuthTransaction
} from "../services/oauthTransaction.service.ts";

import {
    generateGoogleAuthUrl,
    verifyGoogleIdentity
} from "../services/googleOAuth.service.ts";

import {
    findOrCreateGoogleUser
} from "../services/authUser.service.ts";

import {
    rotateAuthSession,
    validateAuthSession,
    revokeAuthSession
} from "../services/authSession.service.ts";

import {
    setOAuthCookie,
    getOAuthCookie,
    clearOAuthCookie,
    setSessionCookie,
    getSessionCookie,
    clearSessionCookie
} from "../utils/authCookies.ts";


// ==================== GOOGLE LOGIN ====================

export const googleLogin = async (
    _req: Request,
    res: Response
): Promise<void> => {

    try {

        const transaction = await createOAuthTransaction();

        const authorizationUrl = generateGoogleAuthUrl(
            transaction.state,
            transaction.nonce,
            transaction.codeChallenge
        );

        setOAuthCookie(
            res,
            transaction.browserBinding
        );

        res.redirect(authorizationUrl);

    } catch {

        res.status(500).json({
            success: false,
            message: "Unable to initiate Google sign-in"
        });
    }
};


// ==================== GOOGLE CALLBACK ====================

export const googleCallback = async (
    req: Request,
    res: Response
): Promise<void> => {

    const { frontendUrl } = getGoogleOAuthConfig();

    const failureUrl = new URL("/login", frontendUrl);
    failureUrl.searchParams.set("error", "authentication_failed");

    const successUrl = new URL("/auth/success", frontendUrl);

    const { code, state, error } = req.query;

    const browserBinding = getOAuthCookie(req);

    clearOAuthCookie(res);

    try {

        if (
            typeof state !== "string" ||
            !browserBinding
        ) {
            res.redirect(failureUrl.toString());
            return;
        }

        const transaction = await consumeOAuthTransaction(
            state,
            browserBinding
        );

        if (
            !transaction ||
            error !== undefined ||
            typeof code !== "string" ||
            !code
        ) {
            res.redirect(failureUrl.toString());
            return;
        }

        const identity = await verifyGoogleIdentity(
            code,
            transaction.codeVerifier,
            transaction.nonce
        );

        const { user } = await findOrCreateGoogleUser(identity);

        const previousToken = getSessionCookie(req);

        const session = await rotateAuthSession(
            user._id,
            previousToken,
            req.get("user-agent")
        );

        setSessionCookie(
            res,
            session.token,
            session.expiresAt
        );

        res.redirect(successUrl.toString());

    } catch {

        res.redirect(failureUrl.toString());
    }
};


// ==================== GET CURRENT SESSION ====================

export const getCurrentSession = async (
    req: Request,
    res: Response
): Promise<void> => {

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

    res.status(200).json({
        success: true,
        data: session
    });
};


// ==================== LOGOUT ====================

export const logout = async (
    req: Request,
    res: Response
): Promise<void> => {

    const token = getSessionCookie(req);

    if (token) {

        const session = await validateAuthSession(token);

        if (session) {

            await revokeAuthSession(
                session.userId,
                session.sessionId
            );
        }
    }

    clearSessionCookie(res);

    res.status(200).json({
        success: true,
        message: "Logged out successfully"
    });
};