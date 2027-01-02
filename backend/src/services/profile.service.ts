import { restricted, adult, birthLimit } from "../config/testers.ts";
import { captureSchedule } from "./analytics/schedule.ts";
import Profile from "../models/profile.model.ts";
import { getLocalDate } from "../utils/workoutDate.ts";
import { validatePreviousStrengthEntries } from "../validators/previousStrength.validator.ts";
import { getLatestBodyMeasurement } from "./bodyMeasurement.service.ts";

export const getProfile = async (userId: string) =>
    (await Profile.findOne({ userId }))?.toObject() ?? null;

export const getPreferences = async (userId: string) =>
    (await getProfile(userId) ?? new Profile().toObject()).preferences;

export const getOnboarding = async (userId: string) => {
    const [profile, measurement] = await Promise.all([
        getProfile(userId), getLatestBodyMeasurement(userId)
    ]);
    return { profile, measurement, onboardingCompleted: !!profile?.onboardingCompleted && (!restricted() || adult(profile.dateOfBirth)) };
};

function text(value: unknown) {
    return typeof value === "string" && value.trim().length > 0;
}

function textList(value: unknown) {
    return Array.isArray(value) && value.length <= 50 &&
        value.every(item => text(item) && item.length <= 100);
}

function pastDate(value: unknown) {
    if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d(?:T.*Z)?$/.test(value)) return false;
    const date = new Date(value);
    return date.getTime() < Date.now() && date.toISOString().slice(0, 10) === value.slice(0, 10);
}

const profileFields = {
    name: text, gender: text, lifestyle: text, activityLevel: text, trainingExperience: text,
    trainingPreferences: text, existingRoutine: text, previousStrength: text,
    dateOfBirth: (value: unknown) => restricted() ? adult(value) : pastDate(value), trainingStartedAt: pastDate,
    fitnessGoals: textList,
    height: (value: unknown) => value === null || Number.isFinite(value), targetWeight: Number.isFinite, targetWaist: Number.isFinite,
    trainingDaysPerWeek: Number.isInteger, availableEquipment: textList
};

const preferenceFields = {
    timezone(value: unknown) {
        if (typeof value !== "string" || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)) return false;
        try {
            new Intl.DateTimeFormat("en", { timeZone: value });
            return true;
        } catch { return false; }
    },
    restDays: (value: unknown) => Array.isArray(value) && value.length < 7 &&
        value.length === new Set(value).size &&
        value.every(day => Number.isInteger(day) && day >= 0 && day <= 6),
    units: text, preferredSplit: text, defaultRestSeconds: Number.isInteger,
    preferAiSplit: (value: unknown) => typeof value === "boolean",
    cardio: textList
};

// Check JSON types before Mongoose casting. Schema validators enforce ranges and enums.
function changesFor(input: unknown, preferences = false, onboarding = false) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Invalid profile data");
    }
    const changes: Record<string, unknown> = {};
    const fields = preferences ? preferenceFields : profileFields;
    for (const key of Object.keys(input)) {
        if (Object.hasOwn(fields, key) || (!preferences && key === "previousStrengthEntries") ||
            (onboarding && key === "preferences")) continue;
        throw new Error("Invalid profile field");
    }
    for (const [key, valid] of Object.entries(fields)) {
        if (!Object.hasOwn(input, key)) continue;
        const value = (input as Record<string, unknown>)[key];
        if (!valid(value)) throw new Error("Invalid " + key);
        changes[preferences ? "preferences." + key : key] = value;
    }
    return changes;
}

export const saveProfile = async (
    userId: string, input: unknown, mode: "put" | "patch" | "preferences" | "onboarding"
) => {
    // Only the onboarding endpoint accepts incremental checklist updates.
    // Existing completed accounts without a checklist stay complete.
    let section: string | undefined;
    if (mode === "onboarding" && input && typeof input === "object" && "setupSection" in input) {
        const { setupSection, ...rest } = input;
        if (typeof setupSection !== "string" ||
            !["about", "training", "equipment", "personal", "plan", "later"].includes(setupSection))
            throw new Error("Invalid setup section");
        section = setupSection;
        input = rest;
    }
    const changes = changesFor(input, mode === "preferences", mode === "onboarding");
    if (mode === "onboarding" && input && typeof input === "object" && "preferences" in input) {
        Object.assign(changes, changesFor(input.preferences, true));
    }
    if (mode !== "preferences" && input && typeof input === "object" && Object.hasOwn(input, "previousStrengthEntries")) {
        const timezone = changes["preferences.timezone"] as string | undefined ??
            (await getPreferences(userId)).timezone;
        changes.previousStrengthEntries = await validatePreviousStrengthEntries(
            userId, (input as Record<string, unknown>).previousStrengthEntries, getLocalDate(timezone)
        );
    }
    const required = ["name", "dateOfBirth"];
    if ((!section && !Object.keys(changes).length) ||
        (mode === "put" && required.some(key => !(key in changes)))) {
        throw new Error("Invalid or incomplete profile");
    }

    const removeHeight = changes.height === null;
    if (removeHeight) delete changes.height;
    const profile = await Profile.findOneAndUpdate(
        { userId }, {
            ...(removeHeight && { $unset: { height: 1 } }),
            ...(Object.keys(changes).length && { $set: changes }),
            ...(section && { $addToSet: { setupSections: section } })
        },
        { upsert: true, returnDocument: "after", runValidators: true }
    );
    if (["trainingDaysPerWeek","preferences.timezone","preferences.restDays"].some(k=>k in changes)) {
        await captureSchedule(userId);
    }
    return profile.toObject();
};

export const completeOnboarding = async (userId: string) => {
    const profile = await Profile.findOneAndUpdate({
        userId, name: { $exists: true, $nin: [null, ""] },
        dateOfBirth: restricted() ? { $gte: new Date("1900-01-01"), $lt: new Date(+new Date(birthLimit()) + 86400000) } : { $lt: new Date() }
    }, { $set: { onboardingCompleted: true } }, { returnDocument: "after" });
    if (!profile) throw new Error("Invalid or incomplete profile");
    return profile;
};
