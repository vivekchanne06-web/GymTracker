import type { RequestHandler } from "express";
import {
    getOnboarding, getPreferences, saveProfile, completeOnboarding
} from "../services/profile.service.ts";
import { getAccount, deleteAccount } from "../services/authUser.service.ts";
import { clearSessionCookie } from "../utils/authCookies.ts";

export const getProfileController: RequestHandler = async (req, res) => {
    const { profile, measurement } = await getOnboarding(req.auth!.userId);
    res.json({ success: true, data: profile && { ...profile, measurement } });
};

export const saveProfileController: RequestHandler = async (req, res) => {
    const data = await saveProfile(req.auth!.userId, req.body, req.method === "PUT" ? "put" : "patch");
    res.json({ success: true, data });
};

export const preferences: RequestHandler = async (req, res) => {
    const { userId } = req.auth!;
    const data = req.method === "PATCH"
        ? (await saveProfile(userId, req.body, "preferences")).preferences
        : await getPreferences(userId);
    res.json({ success: true, data });
};

export const onboarding: RequestHandler = async (req, res) => {
    const { userId } = req.auth!;
    if (req.method === "PATCH") await saveProfile(userId, req.body, "onboarding");
    res.json({ success: true, data: await getOnboarding(userId) });
};

export const finishOnboarding: RequestHandler = async (req, res) => {
    const data = await completeOnboarding(req.auth!.userId);
    res.json({ success: true, data });
};

export const account: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await getAccount(req.auth!.userId) });
};

export const removeAccount: RequestHandler = async (req, res) => {
    if (req.body?.confirmation !== "DELETE" || Object.keys(req.body).length !== 1) {
        throw new Error("Invalid account deletion confirmation");
    }
    await deleteAccount(req.auth!);
    clearSessionCookie(res);
    res.json({ success: true });
};
