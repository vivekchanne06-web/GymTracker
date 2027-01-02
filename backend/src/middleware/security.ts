import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import User from "../models/user.model.ts";
import { UserStatus } from "../types/user.types.ts";

export const observe: RequestHandler = (req, res, next) => {
    const started = Date.now();
    const requestId = randomUUID();
    res.set("X-Request-ID", requestId);
    res.set("X-Frame-Options", "DENY");
    res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (process.env.NODE_ENV === "production") res.set("Strict-Transport-Security", "max-age=31536000");
    res.once("finish", () => {
        const status = res.statusCode;
        const path = req.originalUrl.split("?")[0]!.toLowerCase().replace(/\/$/, "");
        const event = status >= 500 ? "server_error"
            : status === 429 ? (path.includes("/ai/") ? "ai_limit" : "rate_limit")
            : status === 401 || status === 403 ? "access_denied"
            : status === 409 && req.body?.sync ? "sync_conflict"
            : status === 302 && path.endsWith("/google/callback") && String(res.get("location")).includes("authentication_failed") ? "login_failed"
            : status < 300 && req.method === "DELETE" && path.endsWith("/account") ? "account_deleted"
            : status < 300 && /\/auth\/(logout|sessions\/)/.test(path) && req.method !== "GET" ? "session_revoked"
            : undefined;
        if (event) console.info(JSON.stringify({ event, status, requestId, elapsedMs: Date.now() - started, at: new Date().toISOString() }));
    });
    next();
};

function unsafe(value: unknown, depth = 0): boolean {
    if (depth > 24) return true;
    if (!value || typeof value !== "object") return false;
    return Object.entries(value).some(([key, child]) =>
        key.startsWith("$") || key.includes(".") ||
        ["__proto__", "constructor", "prototype", "userId", "role"].includes(key) ||
        unsafe(child, depth + 1));
}

export const validateKeys: RequestHandler = (req, res, next) => {
    if (unsafe(req.body)) {
        res.status(400).json({ success: false, code: "INVALID_INPUT", message: "Invalid request field" });
        return;
    }
    next();
};

export const ownerLimit = (limit: number) => rateLimit({
    windowMs: 60000, limit, keyGenerator: req => req.auth!.userId,
    standardHeaders: "draft-7", legacyHeaders: false,
    message: { success: false, message: "Too many requests. Try again in a minute." },
});

// Local admission barrier for a single Express process. Recheck after acquiring
// the slot since the original session lookup may predate a completed deletion.
const writers = new Map<string, number>();
export const coordinateWrites: RequestHandler = async (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const id = req.auth!.userId;
    const deleting = req.method === "DELETE" && /^\/account\/?$/i.test(req.path);
    const active = writers.get(id) ?? 0;
    if (active < 0 || (deleting && active)) {
        res.status(409).json({ success: false, message: "Account busy. Retry after current changes finish." });
        return;
    }
    writers.set(id, deleting ? -1 : active + 1);
    // Release when the handler ends its response, even if the client disconnected.
    const end = res.end;
    res.end = function (...args: Parameters<typeof end>) {
        res.end = end;
        const count = writers.get(id)!;
        if (count > 1) writers.set(id, count - 1);
        else writers.delete(id);
        return end.apply(res, args);
    } as typeof end;
    if (!await User.exists({ _id: id, status: UserStatus.ACTIVE })) {
        res.status(401).json({ success: false, message: "Account unavailable" });
        return;
    }
    next();
};
