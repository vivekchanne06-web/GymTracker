import type { RequestHandler } from "express";
import Profile from "../models/profile.model.ts";
import { getLocalDate, isLocalDate } from "../utils/workoutDate.ts";

// There is no production switch for public sign-up.
export const restricted = () => process.env.NODE_ENV === "production" || process.env.TESTER_EMAILS !== undefined;
export const notice = "india-test-v1";

export function invited(email: string) {
    if (!restricted()) return true;
    const list = (process.env.TESTER_EMAILS ?? "").toLowerCase().split(",").map(x => x.trim());
    return process.env.APPROVED_NOTICE === notice &&
        list.every(x => /^[^@\s*,]+@[^@\s*,]+\.[^@\s*,]+$/.test(x)) &&
        list.includes(email.toLowerCase().trim());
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
    res.status(403).json({ success: false, message: "India testing requires age 18 or older and completed setup." });
};
