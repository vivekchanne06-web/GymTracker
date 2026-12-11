import type { RequestHandler } from "express";

import {
    createHmac,
    randomBytes,
    timingSafeEqual
} from "node:crypto";


// ==================== CONFIGURATION ====================

const COOKIE_NAME = "gym_session";

const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000;

const MAX_ATTEMPTS = 20;

const LOCKOUT_DURATION = 2 * 60 * 1000;


// ==================== AUTHENTICATION ====================

export const createAuthMiddleware = (): RequestHandler => {

    const isProduction = process.env.NODE_ENV === "production";

    const authDisabled = process.env.GYM_AUTH_DISABLED === "true";

    const pin = process.env.GYM_ACCESS_TOKEN;

    const secret = process.env.GYM_SESSION_SECRET;


    // Validate environment configuration

    if (authDisabled && isProduction) {
        throw new Error(
            "Authentication cannot be disabled in production"
        );
    }

    if (!authDisabled) {

        if (!pin || !/^\d{4}$/.test(pin)) {
            throw new Error(
                "GYM_ACCESS_TOKEN must be a 4-digit PIN"
            );
        }

        if (!secret || !/^[a-fA-F0-9]{64}$/.test(secret)) {
            throw new Error(
                "GYM_SESSION_SECRET must contain 64 hexadecimal characters"
            );
        }
    }


    // ==================== LOGIN PROTECTION ====================

    let failedAttempts = 0;

    let lockedUntil = 0;


    // ==================== COOKIE OPTIONS ====================

    const cookieOptions = {
        httpOnly: true,
        secure: isProduction,
        sameSite: "strict" as const,
        path: "/"
    };


    // ==================== SESSION UTILITIES ====================

    const sign = (payload: string) => {

        return createHmac("sha256", secret!)
            .update(`${pin}:${payload}`)
            .digest("hex");

    };


    const createSession = () => {

        const expiresAt = Date.now() + SESSION_DURATION;

        const nonce = randomBytes(32).toString("hex");

        const payload = `${expiresAt}.${nonce}`;

        return `${payload}.${sign(payload)}`;

    };


    const isValidSession = (token?: string) => {

        if (!token) return false;

        const match = token.match(
            /^(\d+)\.([a-f0-9]{64})\.([a-f0-9]{64})$/
        );

        if (!match) return false;

        const [, expiresAt, nonce, signature] = match;

        if (Number(expiresAt) <= Date.now()) return false;

        const expected = sign(`${expiresAt}.${nonce}`);

        return timingSafeEqual(
            Buffer.from(signature, "hex"),
            Buffer.from(expected, "hex")
        );

    };


    // ==================== REQUEST HANDLER ====================

    return (req, res, next) => {

        const isLogin =
            req.method === "POST" && req.path === "/auth/login";

        const isLogout =
            req.method === "POST" && req.path === "/auth/logout";

        const isSessionCheck =
            req.method === "GET" && req.path === "/auth/session";


        // Development bypass

        if (authDisabled) {

            if (isLogin || isLogout || isSessionCheck) {

                res.json({ success: true });

                return;

            }

            next();

            return;

        }


        // Protect state-changing requests from cross-origin access

        const validOrigin = () => {

            const origin = req.get("origin");
            const host = req.get("host");

            const isLoopback = [
                "127.0.0.1",
                "::1",
                "::ffff:127.0.0.1"
            ].includes(req.socket.remoteAddress ?? "");

            // Development and automated testing
            if (!isProduction) {

                return (
                    origin === "http://localhost:5173" ||
                    origin === "http://127.0.0.1:5173" ||
                    (
                        isLoopback &&
                        Boolean(
                            host &&
                            /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
                            origin === `http://${host}`
                        )
                    )
                );

            }

            // Local production testing
            if (isLoopback && host === "localhost:3000") {
                return origin === "http://localhost:3000";
            }

            // Hosted production
            return Boolean(
                host && origin === `https://${host}`
            );

        };


        // ==================== LOGIN ====================

        if (isLogin) {

            if (!validOrigin() || !req.is("application/json")) {

                res.status(403).json({
                    success: false,
                    message: "Invalid login request"
                });

                return;

            }

            const now = Date.now();

            if (lockedUntil > now) {

                res.set(
                    "Retry-After",
                    String(Math.ceil((lockedUntil - now) / 1000))
                );

                res.status(429).json({
                    success: false,
                    message: "Too many login attempts"
                });

                return;

            }

            if (lockedUntil !== 0) {

                failedAttempts = 0;
                lockedUntil = 0;

            }

            const enteredPin = req.body?.pin;

            const validPin =
                typeof enteredPin === "string" &&
                /^\d{4}$/.test(enteredPin) &&
                timingSafeEqual(
                    Buffer.from(enteredPin),
                    Buffer.from(pin!)
                );

            if (!validPin) {

                failedAttempts++;

                if (failedAttempts >= MAX_ATTEMPTS) {

                    lockedUntil = now + LOCKOUT_DURATION;

                }

                res.status(401).json({
                    success: false,
                    message: "Invalid PIN"
                });

                return;

            }

            failedAttempts = 0;
            lockedUntil = 0;

            res.cookie(COOKIE_NAME, createSession(), {
                ...cookieOptions,
                maxAge: SESSION_DURATION
            });

            res.json({ success: true });

            return;

        }


        // ==================== LOGOUT ====================

        if (isLogout) {

            if (!validOrigin()) {

                res.status(403).json({
                    success: false,
                    message: "Invalid origin"
                });

                return;

            }

            res.clearCookie(COOKIE_NAME, cookieOptions);

            res.json({ success: true });

            return;

        }


        // ==================== VALIDATE SESSION ====================

        const token = req.headers.cookie
            ?.split(";")
            .map(cookie => cookie.trim())
            .find(cookie => cookie.startsWith(`${COOKIE_NAME}=`))
            ?.slice(COOKIE_NAME.length + 1);


        if (!isValidSession(token)) {

            res.status(401).json({
                success: false,
                message: "Authentication required"
            });

            return;

        }


        // Session status

        if (isSessionCheck) {

            res.json({ success: true });

            return;

        }


        // Protect authenticated write operations

        if (
            !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
            !validOrigin()
        ) {

            res.status(403).json({
                success: false,
                message: "Invalid origin"
            });

            return;

        }

        next();

    };

};