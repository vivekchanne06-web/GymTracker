import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import connectDB from "../config/db.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import { scheduledWorkoutStatuses, WorkoutStatus } from "../types/workoutSession.types.ts";
import { isLocalDate } from "../utils/workoutDate.ts";

const legacyIndexName = "unique_user_training_date";
const legacySessions = {
    startMode: { $exists: false },
    scheduledDate: { $exists: false },
    localDate: { $type: "string" },
    status: { $in: scheduledWorkoutStatuses }
} as const;

export async function workoutSessionIndexesReady() {
    const { toCreate, toDrop } = await WorkoutSession.diffIndexes();
    return toCreate.length === 0 && !toDrop.includes(legacyIndexName);
}

export async function migrateWorkoutSessions(apply = false) {
    if (process.env.NODE_ENV === "production" || mongoose.connection.db?.databaseName !== "gymtracker_v2_dev") {
        throw new Error("Unexpected database");
    }
    const collection = WorkoutSession.collection;
    const { toDrop } = await WorkoutSession.diffIndexes();
    const replacesLegacyIndex = toDrop.includes(legacyIndexName);
    if (replacesLegacyIndex) {
        const legacy = (await collection.indexes()).find(index => index.name === legacyIndexName);
        const filter = legacy?.partialFilterExpression;
        const statuses = filter?.status?.$in;
        if (legacy?.unique !== true || legacy.key.userId !== 1 || legacy.key.localDate !== 1 ||
            Object.keys(legacy.key).length !== 2 || Object.keys(filter ?? {}).length !== 2 ||
            filter?.localDate?.$type !== "string" || !Array.isArray(statuses) || statuses.length !== 3 ||
            ![WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.SKIPPED]
                .every(status => statuses.includes(status))) {
            throw new Error("Unexpected legacy workout date index definition");
        }
    }

    let sessionsToBackfill = 0;
    for await (const session of collection.find(legacySessions, { projection: { userId: 1, localDate: 1 } })) {
        if (!(session.userId instanceof mongoose.Types.ObjectId) || !isLocalDate(session.localDate)) {
            throw new Error("Invalid historical workout owner or date");
        }
        sessionsToBackfill++;
    }
    const duplicate = await collection.aggregate([
        { $match: { $or: [
            legacySessions,
            { scheduledDate: { $type: "string" }, status: { $in: scheduledWorkoutStatuses } }
        ] } },
        { $group: {
            _id: { userId: "$userId", date: { $ifNull: ["$scheduledDate", "$localDate"] } },
            count: { $sum: 1 }
        } },
        { $match: { count: { $gt: 1 } } },
        { $limit: 1 }
    ]).next();
    if (duplicate) throw new Error("Duplicate scheduled dates require review before migration");

    const preview = { sessionsToBackfill, replacesLegacyIndex };
    if (!apply) return preview;

    await WorkoutSession.createIndexes();
    await collection.updateMany(legacySessions, [{ $set: { scheduledDate: "$localDate" } }]);
    if (await collection.countDocuments(legacySessions)) {
        throw new Error("Workout date backfill verification failed");
    }
    if (replacesLegacyIndex) await collection.dropIndex(legacyIndexName);
    if (!await workoutSessionIndexesReady()) {
        throw new Error("Workout index migration verification failed");
    }
    return preview;
}

// Optional performance index. It does not change documents or gate application readiness.
export async function exerciseHistoryIndex(apply=false):Promise<{index:string;needsCreation:boolean}> {
    if (process.env.NODE_ENV === "production" || mongoose.connection.db?.databaseName !== "gymtracker_v2_dev") throw new Error("Unexpected database");
    const collection=WorkoutSession.collection;
    const key={userId:1,"exercises.exerciseSlug":1,startedAt:-1,_id:-1} as const;
    const name="user_exercise_history";
    const existing=(await collection.indexes()).find(index=>index.name===name);
    if(existing && (JSON.stringify(existing.key)!==JSON.stringify(key) || existing.unique ||
        existing.hidden || existing.partialFilterExpression || existing.sparse))
        throw new Error("Unexpected exercise history index definition");
    if(apply && !existing) {
        await collection.createIndex(key,{name});
        return exerciseHistoryIndex(false);
    }
    return { index:name,needsCreation:!existing };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await import("dotenv/config");
        const args = process.argv.slice(2);
        if (args.some(arg => arg !== "--apply" && arg !== "--exercise-history")) throw new Error("Unknown migration option");
        const apply = args.includes("--apply");
        if (apply && new URL(process.env.MONGO_URI ?? "").host !== process.env.MIGRATION_HOST) {
            throw new Error("Set MIGRATION_HOST to the verified V2 MongoDB host");
        }
        await connectDB();
        console.table(args.includes("--exercise-history") ? await exerciseHistoryIndex(apply) : await migrateWorkoutSessions(apply));
    } catch (error) {
        console.error("Workout session migration stopped:",
            error instanceof mongoose.mongo.MongoError ? error.code :
                error instanceof Error && error.constructor === Error ? error.message :
                    "Configuration or connection error");
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
