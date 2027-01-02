import DailyActivity from "../../models/dailyActivity.model.ts";
import { Entry } from "../coach/storage.ts";
import AIRecommendationHistory from "../../models/aiRecommendation.model.ts";
import { Types } from "mongoose";
import WorkoutSession from "../../models/workoutSession.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import Profile from "../../models/profile.model.ts";
import CustomExercise from "../../models/customExercise.model.ts";
import BodyMeasurement from "../../models/bodyMeasurement.model.ts";
import { getAccount } from "../authUser.service.ts";
import type { Input } from "./query.ts";

// Private fitness export reads only allowlisted collections, never credentials or retry receipts.
export async function exportFitness(userId: string, section: string, input: Input) {
    const { cursor } = input;
    if (
        Object.keys(input).some((k) => k !== "cursor") ||
        (cursor !== undefined && (typeof cursor !== "string" || !/^[a-f0-9]{24}$/.test(cursor)))
    )
        throw new Error("Invalid export cursor");
    if (section === "profile") {
        const [account, profile] = await Promise.all([
            getAccount(userId, true),
            Profile.findOne({ userId }).select("+scheduleHistory").lean(),
        ]);
        return { entries: [{ account, profile }], nextCursor: null };
    }
    const collection = new Map([
        ["activity", DailyActivity.collection],
        ["coach", Entry.collection],
        ["workouts", WorkoutSession.collection],
        ["programs", WorkoutPlan.collection],
        ["exercises", CustomExercise.collection],
        ["measurements", BodyMeasurement.collection],
        ["recommendations", AIRecommendationHistory.collection],
    ]).get(section);
    if (!collection) throw new Error("Invalid export section");
    const rows = collection
        .find(
            {
                userId: new Types.ObjectId(userId),
                ...(section === "recommendations" ? { currentVersion: { $gt: 0 } } : {}),
                ...(section === "coach" ? { expires: { $gt: new Date() }, result: { $exists: true } } : {}),
                ...(cursor ? { _id: { $gt: new Types.ObjectId(cursor) } } : {}),
            },
            { projection: section === "recommendations"
                ? { userId: 1, programId: 1, dayId: 1, scheduledDate: 1, currentVersion: 1, revisions: 1, decisionSequence: 1, decisions: 1, createdAt: 1, updatedAt: 1 }
                : section === "coach"
                ? { question: 1, result: 1, state: 1, createdAt: 1, expires: 1 }
                : { receipts: 0, startRequestKey: 0, startRequestSignature: 0, setRequests: 0 }, maxTimeMS: 10000 },
        )
        .sort({ _id: 1 })
        .limit(21)
        .batchSize(3);
    const entries = [];
    let bytes = 0;
    for await (const row of rows) {
        bytes += Buffer.byteLength(JSON.stringify(row));
        if (entries.length === 20 || (entries.length && bytes > 4194304))
            return { entries, nextCursor: String(entries.at(-1)!._id) };
        entries.push(row);
    }
    return { entries, nextCursor: null };
}
