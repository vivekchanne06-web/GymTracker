import type { RequestHandler } from "express";
import Profile from "../models/profile.model.ts";
import { getLocalDate, isLocalDate } from "../utils/workoutDate.ts";

// Local development without release settings uses the existing local OAuth flow.
// Production requires both an explicit audience and the approved disclosure.
export const restricted = () => process.env.NODE_ENV === "production" || process.env.RENDER === "true" ||
    process.env.REGISTRATION_MODE !== undefined || process.env.TESTER_EMAILS !== undefined ||
    process.env.APPROVED_NOTICE !== undefined;
export const notice = "india-public-v1";

function validEmail(email: string) {
    return /^[^@\s*,]+@[^@\s*,]+\.[^@\s*,]+$/.test(email);
}

export function registrationOpen() {
    if (process.env.APPROVED_NOTICE !== notice) return false;
    if (process.env.REGISTRATION_MODE === "public") return true;
    return process.env.REGISTRATION_MODE === "invite" &&
        (process.env.TESTER_EMAILS ?? "").split(",").every(value => validEmail(value.trim()));
}

export function emailAllowed(email: string) {
    if (!restricted()) return true;
    if (!registrationOpen() || !validEmail(email)) return false;
    return process.env.REGISTRATION_MODE === "public" ||
        (process.env.TESTER_EMAILS ?? "").split(",").some(value => value.trim().toLowerCase() === email.toLowerCase());
}

// India calendar date. A leap-day birthday reaches 18 on March 1 in a non-leap year.
export function birthLimit(now = new Date()) {
    const today = getLocalDate("Asia/Kolkata", now);
    const cutoff = String(Number(today.slice(0, 4)) - 18) + today.slice(4);
    const fallback = cutoff.slice(0, 8) + "28";
    return isLocalDate(cutoff) ? cutoff : fallback;
}
export function adult(value: unknown, now = new Date()) {
    const date = value instanceof Date ? value.toISOString().slice(0, 10) : value;
    return isLocalDate(date) && date >= "1900-01-01" && date <= birthLimit(now);
}

export const requireEligible: RequestHandler = async (req, res, next) => {
    if (!restricted()) return next();
    const path = req.path.toLowerCase().replace(/\/$/, "");
    if ((req.method === "GET" && (["/users/me", "/onboarding", "/profile"].includes(path) ||
        path.startsWith("/account/export/"))) || (req.method === "DELETE" && path === "/account")) return next();
    if (["PATCH", "PUT"].includes(req.method) && ["/profile", "/onboarding"].includes(path) &&
        adult(req.body?.dateOfBirth)) return next();
    const profile = await Profile.findOne({ userId: req.auth!.userId }).select("dateOfBirth onboardingCompleted").lean();
    if (adult(profile?.dateOfBirth) && (profile?.onboardingCompleted ||
        ["/onboarding", "/onboarding/complete", "/profile"].includes(path))) return next();
    res.status(403).json({ success: false, message: "Complete setup to continue. Access for ages 16–17 is pending." });
};
