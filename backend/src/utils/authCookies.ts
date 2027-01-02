import type {
    Request,
    Response,
    CookieOptions
} from "express";

import { SESSION_CONFIG } from "../config/session.ts";

import {
    OAUTH_TRANSACTION_DURATION
} from "../config/googleOAuth.ts";

export const OAUTH_COOKIE_NAME = "gymtracker_v2_oauth";


// ==================== BASE COOKIE OPTIONS ====================

const getCookieOptions = (): CookieOptions => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
});


// ==================== READ COOKIE ====================

const readCookie = (
    req: Request,
    name: string
): string | null => {

    const cookieHeader = req.headers.cookie;

    if (!cookieHeader) {
        return null;
    }

    const matches = cookieHeader
        .split(";")
        .map(cookie => cookie.trim())
        .filter(cookie => cookie.startsWith(`${name}=`));

    if (matches.length !== 1) {
        return null;
    }

    const value = matches[0]!.slice(name.length + 1);

    if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
        return null;
    }

    return value;
};


// ==================== SESSION COOKIE ====================

export const setSessionCookie = (
    res: Response,
    token: string,
    expiresAt: Date
): void => {

    res.cookie(SESSION_CONFIG.cookieName, token, {
        ...getCookieOptions(),
        expires: expiresAt
    });
};


export const getSessionCookie = (
    req: Request
): string | null => {

    return readCookie(req, SESSION_CONFIG.cookieName);
};


export const clearSessionCookie = (
    res: Response
): void => {

    res.clearCookie(
        SESSION_CONFIG.cookieName,
        getCookieOptions()
    );
};


// ==================== OAUTH COOKIE ====================

const getOAuthCookieOptions = (): CookieOptions => ({
    ...getCookieOptions(),
    path: "/api/v1/auth/google"
});


export const setOAuthCookie = (
    res: Response,
    browserBinding: string
): void => {

    res.cookie(OAUTH_COOKIE_NAME, browserBinding, {
        ...getOAuthCookieOptions(),
        maxAge: OAUTH_TRANSACTION_DURATION
    });
};


export const getOAuthCookie = (
    req: Request
): string | null => {

    return readCookie(req, OAUTH_COOKIE_NAME);
};


export const clearOAuthCookie = (
    res: Response
): void => {

    res.clearCookie(
        OAUTH_COOKIE_NAME,
        getOAuthCookieOptions()
    );
};