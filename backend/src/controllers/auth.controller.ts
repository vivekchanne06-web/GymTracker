import { emailAllowed, registrationOpen, restricted, notice } from "../config/testers.ts";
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
    listAuthSessions,
    revokeAllAuthSessions,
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
    req: Request,
    res: Response
): Promise<void> => {

    try {

        if (restricted()) {
            if (!registrationOpen()) {
                res.status(403).send("Sign-in is currently closed.");
                return;
            }
            if (req.method !== "POST") {
                res.redirect("/registration.html");
                return;
            }
            if (req.body?.age !== "adult" || req.body?.resident !== "yes" ||
                req.body?.terms !== notice || req.body?.privacy !== notice) {
                res.status(403).send("Confirm eligibility, accept the terms and review the privacy notice.");
                return;
            }
        }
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

        if (req.method === "POST") res.redirect(303, authorizationUrl);
        else res.redirect(authorizationUrl);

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

        if (!emailAllowed(identity.email)) {
            res.redirect(failureUrl.toString());
            return;
        }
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

export const getCurrentSession = (req: Request, res: Response) => {
    res.json({ success: true, data: req.auth });
};

export const listSessions = async (req: Request, res: Response) => {
    const sessions = await listAuthSessions(req.auth!.userId);
    res.json({ success: true, data: sessions });
};

export const revokeSession = async (req: Request, res: Response) => {
    const { userId, sessionId } = req.auth!;
    const target = String(req.params.id);
    if (!await revokeAuthSession(userId, target)) {
        throw new Error("Session not found");
    }
    if (target.toLowerCase() === sessionId) clearSessionCookie(res);
    res.json({ success: true });
};

export const logout = async (req: Request, res: Response) => {
    const { userId, sessionId } = req.auth!;
    await revokeAuthSession(userId, sessionId);
    clearSessionCookie(res);
    res.json({ success: true });
};

export const logoutOthers = async (req: Request, res: Response) => {
    const { userId, sessionId } = req.auth!;
    await revokeAllAuthSessions(userId, sessionId);
    res.json({ success: true });
};

export const logoutAll = async (req: Request, res: Response) => {
    await revokeAllAuthSessions(req.auth!.userId);
    clearSessionCookie(res);
    res.json({ success: true });
};
