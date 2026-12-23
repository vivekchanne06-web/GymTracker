import { afterAll, beforeAll, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import WorkoutSession from "../../models/workoutSession.model.ts";
import {
    migrateWorkoutSessions, exerciseHistoryIndex,
    workoutSessionIndexesReady
} from "../../migrations/workoutSessions.ts";
import { WorkoutStartMode, WorkoutStatus } from "../../types/workoutSession.types.ts";

let mongo: MongoMemoryServer;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri("gymtracker_v2_dev"), { autoIndex: false, autoCreate: false });
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

it("previews and replaces the date index while preserving historical workout data", async () => {
    const collection = WorkoutSession.collection;
    await collection.createIndex({ userId: 1, localDate: 1 }, {
        name: "unique_user_training_date",
        unique: true,
        partialFilterExpression: {
            localDate: { $type: "string" },
            status: { $in: [WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.SKIPPED] }
        }
    });
    const userId = new mongoose.Types.ObjectId();
    const localDate = "2026-01-05";
    const session = await WorkoutSession.create({
        userId, split: "Legacy", day: 1, localDate, status: WorkoutStatus.COMPLETED,
        notes: "Preserve these notes", startedAt: new Date("2026-01-05T20:00:00Z")
    });
    const before = await collection.findOne({ _id: session._id });
    expect(await workoutSessionIndexesReady()).toBe(false);
    expect(await migrateWorkoutSessions()).toEqual({ sessionsToBackfill: 1, replacesLegacyIndex: true });
    expect(await collection.findOne({ _id: session._id })).toEqual(before);

    await migrateWorkoutSessions(true);
    expect(await workoutSessionIndexesReady()).toBe(true);
    expect(await collection.findOne({ _id: session._id })).toEqual({ ...before, scheduledDate: localDate });
    expect(await migrateWorkoutSessions(true)).toEqual({ sessionsToBackfill: 0, replacesLegacyIndex: false });

    await WorkoutSession.create({
        userId, split: "Freestyle", day: 1, localDate, startMode: WorkoutStartMode.FREESTYLE
    });
    await expect(WorkoutSession.create({
        userId, split: "Planned", day: 1, localDate, scheduledDate: localDate,
        status: WorkoutStatus.PARTIAL, startMode: WorkoutStartMode.SCHEDULED
    })).rejects.toMatchObject({ code: 11000 });

    const snapshot = await collection.find({}).sort({_id:1}).toArray();
    expect((await exerciseHistoryIndex()).needsCreation).toBe(true);
    expect((await exerciseHistoryIndex(true)).needsCreation).toBe(false);
    expect((await exerciseHistoryIndex(true)).needsCreation).toBe(false);
    expect(await collection.find({}).sort({_id:1}).toArray()).toEqual(snapshot);
    expect(await workoutSessionIndexesReady()).toBe(true);

    const ambiguous = await WorkoutSession.create({
        userId, split: "Unknown", day: 1, localDate, status: WorkoutStatus.COMPLETED
    });
    await expect(migrateWorkoutSessions()).rejects.toThrow("Duplicate scheduled dates");
    expect(await collection.findOne({ _id: ambiguous._id })).not.toHaveProperty("scheduledDate");
});

it("rejects a migration against a different database", async () => {
    await mongoose.disconnect();
    await mongoose.connect(mongo.getUri("isolated_other_database"), { autoIndex: false, autoCreate: false });
    await expect(migrateWorkoutSessions(true)).rejects.toThrow("Unexpected database");
});
