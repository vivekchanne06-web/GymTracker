import mongoose, { Types } from "mongoose";
import { pathToFileURL } from "node:url";
import connectDB from "../config/db.ts";
import { UserStatus } from "../types/user.types.ts";
import User from "../models/user.model.ts";
import Profile from "../models/profile.model.ts";
import WorkoutPlan from "../models/workoutPlan.model.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import BodyMeasurement from "../models/bodyMeasurement.model.ts";
import AuthSession from "../models/authSession.model.ts";
import OAuthTransaction from "../models/oauthTransaction.model.ts";
import Exercise from "../models/exercise.model.ts";
import { WorkoutStatus } from "../types/workoutSession.types.ts";

const privateModels = [Profile, WorkoutPlan, WorkoutSession, BodyMeasurement];
const missingOwner = { userId: { $exists: false } };

export async function migrateOwnership(apply: boolean, ownerId?: string, subject?: string) {
    const db = mongoose.connection.db;
    if (process.env.NODE_ENV === "production" || !db || db.databaseName !== "gymtracker_v2_dev") throw new Error("Unexpected database");
    const counts = await Promise.all(privateModels.map(async model => ({
        collection: model.collection.name,
        total: await model.collection.countDocuments(),
        unowned: await model.collection.countDocuments(missingOwner)
    })));
    console.table(counts);
    const hasLegacy = counts.some(row => row.unowned > 0);
    if (!apply && !ownerId && !subject && hasLegacy) {
        console.log("Counts only. Verify the owner to preview relationships and conflicts.");
        return;
    }

    const owner = mongoose.isObjectIdOrHexString(ownerId) ? new Types.ObjectId(ownerId) : null;
    if ((hasLegacy || ownerId || subject) && (!owner || !subject || !await User.exists({ _id: owner, googleId: subject, emailVerifiedAt: { $type: "date" }, status: UserStatus.ACTIVE }))) {
        throw new Error("Legacy owner verification failed");
    }

    await validateRecords(owner);
    if (!apply) return;
    for (const [i, model] of privateModels.entries()) {
        if (owner && model === Profile) {
            await model.collection.updateMany({ ...missingOwner, "preferences.restDays": { $exists: false } },
                { $set: { "preferences.restDays": [0] } });
        }
        if (owner) await model.collection.updateMany(missingOwner, { $set: { userId: owner } });
        if (await model.collection.countDocuments(missingOwner) ||
            await model.collection.countDocuments() !== counts[i]!.total) throw new Error("Ownership verification failed");
    }
    await validateRecords(null);
    for (const model of [...privateModels, User, AuthSession, OAuthTransaction, Exercise]) {
        await model.createIndexes();
        if ((await model.diffIndexes()).toCreate.length) throw new Error("Index verification failed");
    }


    // Match names AND key patterns. Never use syncIndexes on personal records.
    for (const [collection, name, field] of [
        [WorkoutPlan.collection, "day_1", "day"],
        [WorkoutPlan.collection, "split_1", "split"],
        [WorkoutSession.collection, "unique_active_workout", "status"]
    ] as const) {
        const index = (await collection.indexes()).find(item => item.name === name);
        if (index?.unique && Object.keys(index.key).length === 1 && index.key[field] === 1) {
            await collection.dropIndex(name);
        }
    }
}

async function validateRecords(owner: Types.ObjectId | null) {
    // Check projected ownership before writing. Never repair ambiguous links automatically.
    const users = new Set((await User.distinct("_id")).map(String));
    const unique = new Set<string>();
    const plans = new Map<string, string>();
    for (const model of privateModels) {
        const cursor = model.collection.find({}, { projection: { userId: 1, day: 1, status: 1, workoutPlanId: 1 } });
        for await (const row of cursor) {
            const id = row.userId === undefined ? owner : row.userId;
            if (!(id instanceof Types.ObjectId) || !users.has(String(id))) throw new Error("Invalid existing owner");
            let key;
            if (model === Profile) key = "profile/" + id;
            if (model === WorkoutPlan) {
                key = "plan/" + id + "/" + row.day;
                plans.set(String(row._id), String(id));
            }
            if (model === WorkoutSession) {
                if (!(row.workoutPlanId instanceof Types.ObjectId) || plans.get(String(row.workoutPlanId)) !== String(id)) throw new Error("Invalid workout-plan relationship");
                if (row.status === WorkoutStatus.IN_PROGRESS) key = "active/" + id;
            }
            if (key && unique.has(key)) throw new Error("Ownership would violate a unique index");
            if (key) unique.add(key);
        }
    }
}

// Keep OAuth available for verifying the owner before personal data can be written.
export async function ownershipReady() {
    for (const model of privateModels) {
        if (await model.collection.findOne(missingOwner, { projection: { _id: 1 } })) return false;
        if ((await model.diffIndexes()).toCreate.length) return false;
    }
    return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        if (process.argv.slice(2).some(arg => arg !== "--apply")) throw new Error("Unknown migration option");
        await import("dotenv/config");
        if (process.argv.includes("--apply") &&
            new URL(process.env.MONGO_URI ?? "").host !== process.env.MIGRATION_HOST) {
            throw new Error("Set MIGRATION_HOST to the verified V2 MongoDB host before applying");
        }
        await connectDB();
        await migrateOwnership(process.argv.includes("--apply"), process.env.LEGACY_OWNER_ID, process.env.LEGACY_GOOGLE_SUB);
    } catch (error) {
        console.error("Migration stopped:", error instanceof mongoose.mongo.MongoError ? error.code : error instanceof Error && error.constructor === Error ? error.message : "configuration or connection error");
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
