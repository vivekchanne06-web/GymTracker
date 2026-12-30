import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import DailyActivity from "../models/dailyActivity.model.ts";
import User from "../models/user.model.ts";
import { UserStatus } from "../types/user.types.ts";
import { getPreferences } from "../services/profile.service.ts";
import { addLocalDays, getLocalDate, isLocalDate } from "../utils/workoutDate.ts";

const router = Router();
const limits = { steps: 500000, distanceMeters: 1000000, activeMinutes: 1440 };
type Metrics = Partial<Record<keyof typeof limits, number>>;

function validate(body: unknown, goal = false): Metrics {
    if (!body || typeof body !== "object" || Array.isArray(body) || (!goal && !Object.keys(body).length))
        throw Error("Invalid activity entry");
    for (const [key, value] of Object.entries(body)) {
        if (!Object.hasOwn(limits, key) || !Number.isSafeInteger(value) ||
            value < Number(goal) || value > limits[key as keyof Metrics])
            throw Error("Invalid activity value");
    }
    return body;
}

// One whole snapshot per date. A manual correction supersedes even a more
// complete provider snapshot. Missing fields stay unknown.
export function reconcile<T extends { localDate: string; source: string }>(rows: T[]) {
    const days = new Map<string, T>();
    for (const row of rows) {
        if (!days.has(row.localDate) || row.source === "manual") days.set(row.localDate, row);
    }
    return [...days.values()];
}

router.get(["/", "/today"], async (req, res) => {
    const { userId } = req.auth!;
    const { timezone } = await getPreferences(userId);
    const today = getLocalDate(timezone);
    const summary = req.path === "/today";
    const end = summary ? today : req.query.end ?? today;
    if (!isLocalDate(end) || end > today || end < "1900-01-01") throw Error("Invalid activity date");
    const start = summary ? end : addLocalDays(end, -29);
    const [user, rows] = await Promise.all([
        User.findById(userId).select("activityGoals").lean(),
        DailyActivity.find({ userId, localDate: { $gte: start, $lte: end }, source: "manual" })
            .select("-_id localDate timezone source steps activeMinutes distanceMeters")
            .sort({ localDate: -1 }).lean(),
    ]);
    res.json({ success: true, data: {
        today, timezone, start, end, goals: user?.activityGoals ?? {}, days: reconcile(rows),
    } });
});

router.use(rateLimit({
    windowMs: 60000, limit: 30, keyGenerator: req => req.auth!.userId,
    standardHeaders: "draft-7", legacyHeaders: false,
    message: { success: false, message: "Too many activity changes. Try again in a minute." },
}));

router.put("/goals", async (req, res) => {
    await User.updateOne({ _id: req.auth!.userId, status: UserStatus.ACTIVE },
        { $set: { activityGoals: validate(req.body, true) } });
    res.json({ success: true });
});

router.route("/manual/:date")
    .put(async (req, res) => {
        const { userId } = req.auth!;
        const localDate = req.params.date;
        const { timezone } = await getPreferences(userId);
        if (!isLocalDate(localDate) || localDate < "1900-01-01" || localDate > getLocalDate(timezone))
            throw Error("Invalid activity date");
        const values = validate(req.body);
        const key = { userId, localDate, source: "manual" } as const;
        const removed = Object.keys(limits).filter(k => !Object.hasOwn(values, k));
        const result = await DailyActivity.updateOne(key, {
            $setOnInsert: { timezone }, $set: values,
            $unset: Object.fromEntries(removed.map(k => [k, 1])),
        }, { upsert: true });
        if (result.upsertedId && !await User.exists({ _id: userId, status: UserStatus.ACTIVE })) {
            await DailyActivity.deleteOne({ ...key, _id: result.upsertedId });
            throw Error("Account is not active");
        }
        res.json({ success: true });
    })
    .delete(async (req, res) => {
        if (!isLocalDate(req.params.date)) throw Error("Invalid activity date");
        await DailyActivity.deleteOne({ userId: req.auth!.userId, localDate: req.params.date, source: "manual" });
        res.json({ success: true });
    });

export default router;
