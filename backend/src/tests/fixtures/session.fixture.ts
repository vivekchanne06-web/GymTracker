import { beforeEach } from "vitest";
import { Types } from "mongoose";
import request from "supertest";
import type { Express } from "express";
import User from "../../models/user.model.ts";
import Profile from "../../models/profile.model.ts";
import { createAuthSession } from "../../services/authSession.service.ts";
import { SESSION_CONFIG } from "../../config/session.ts";

export const userId = new Types.ObjectId();
export const origin = "http://localhost:5173";

export async function signIn(id = new Types.ObjectId()) {
    const user = await User.create({
        _id: id, googleId: String(id), name: "Test User",
        email: id + "@example.org", emailVerifiedAt: new Date()
    });
    return deviceCookie(user._id);
}

export async function deviceCookie(id: Types.ObjectId) {
    const session = await createAuthSession(id);
    return SESSION_CONFIG.cookieName + "=" + session.token;
}

let cookie: string;
beforeEach(async () => { cookie = await signIn(userId); });

export function client(app: Express, sessionCookie = cookie) {
    return request.agent(app).set("Cookie", sessionCookie).set("Origin", origin);
}

export async function restOnSunday() {
    await Profile.updateOne({ userId }, { $set: { "preferences.restDays": [0] } }, { upsert: true });
}
