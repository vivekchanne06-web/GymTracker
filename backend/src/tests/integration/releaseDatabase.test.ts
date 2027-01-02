import { productionDatabase } from "../../config/production.ts";
import connectDB from "../../config/db.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import { migrateOwnership } from "../../migrations/ownership.ts";
import { migrateWorkoutSessions, exerciseHistoryIndex } from "../../migrations/workoutSessions.ts";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { expect, it, vi } from "vitest";
import { prepareReleaseDatabase } from "../../config/releaseDatabase.ts";
import { workoutProgramsReady } from "../../migrations/workoutPrograms.ts";
import { workoutSessionIndexesReady } from "../../migrations/workoutSessions.ts";
import { ownershipReady } from "../../migrations/ownership.ts";
import Exercise from "../../models/exercise.model.ts";

it.each(["Gym_Tracker", "gymtracker_v2_prod"])("only initializes empty %s with explicit opt-in and preserves IDs", async (name) => {
    const local = await MongoMemoryServer.create();
    try {
        await mongoose.connect(local.getUri(name), { autoIndex: false, autoCreate: false });
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("INITIALIZE_EMPTY_DB", "no");
        await expect(prepareReleaseDatabase()).rejects.toThrow("Incomplete catalog");
        vi.stubEnv("INITIALIZE_EMPTY_DB", "yes");
        await prepareReleaseDatabase();
        const original = await Exercise.distinct("_id");
        expect(original).toHaveLength(288);
        await prepareReleaseDatabase();
        expect(await Exercise.distinct("_id")).toEqual(original);
        expect(await workoutProgramsReady()).toBe(true);
        expect(await workoutSessionIndexesReady()).toBe(true);
        expect(await ownershipReady()).toBe(true);
        await Exercise.deleteOne({ _id: original[0] });
        await expect(prepareReleaseDatabase()).rejects.toThrow("Incomplete catalog");
        expect(await Exercise.countDocuments()).toBe(287);
    } finally {
        vi.unstubAllEnvs();
        await mongoose.disconnect();
        await local.stop();
    }
});

it("limits production to authenticated V2 SRV targets", () => {
    const base = "mongodb+srv://a:b@example.org/";
    const atlas = "mongodb+srv://a:b@gymtracker-v2.zj5bocy.mongodb.net/";
    expect(productionDatabase(new URL(atlas + "Gym_Tracker"))).toBe("Gym_Tracker");
    expect(() => productionDatabase(new URL(atlas + "gym_tracker"))).toThrow();
    expect(() => productionDatabase(new URL(base + "Gym_Tracker"))).toThrow();
    for (const name of ["gymtracker_v2_dev", "gymtracker_v2_prod"])
        expect(productionDatabase(new URL(base + name + "?retryWrites=true&w=majority"))).toBe(name);
    for (const path of ["", "gymtracker", "gymtracker_v2_dev_copy", "gymtracker_v2_dev?tls=false"])
        expect(() => productionDatabase(new URL(base + path))).toThrow();
    expect(() => productionDatabase(new URL("mongodb+srv://example.org/gymtracker_v2_dev"))).toThrow();
});

it("requires existing V2 data, preserves records across restarts and blocks production migrations", async () => {
    const local = await MongoMemoryServer.create();
    try {
        await mongoose.connect(local.getUri("gymtracker_v2_dev"), { autoIndex: false, autoCreate: false });
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("MONGO_URI", "mongodb+srv://a:b@example.org/gymtracker_v2_dev");
        vi.stubEnv("INITIALIZE_EMPTY_DB", "yes");
        await expect(prepareReleaseDatabase()).rejects.toThrow("Incomplete catalog");
        expect(await Exercise.countDocuments()).toBe(0);
        vi.stubEnv("INITIALIZE_EMPTY_DB", "no");
        await Exercise.insertMany(exerciseSeed);
        const original = await Exercise.distinct("_id");
        const workout = { _id: new mongoose.Types.ObjectId(), userId: new mongoose.Types.ObjectId(),
            exercises: [{ exerciseId: original[0], sets: [{ weight: 30, reps: 10 }] }] };
        await WorkoutSession.collection.insertOne(workout);
        await prepareReleaseDatabase();
        await prepareReleaseDatabase();
        expect(await workoutProgramsReady()).toBe(true);
        expect(await ownershipReady()).toBe(true);
        expect(await workoutSessionIndexesReady()).toBe(true);
        await expect(connectDB()).rejects.toThrow("Production migration or seed blocked");
        await expect(migrateOwnership(true)).rejects.toThrow("Unexpected database");
        await expect(migrateWorkoutSessions(true)).rejects.toThrow();
        await expect(exerciseHistoryIndex(true)).rejects.toThrow();
        expect(await Exercise.distinct("_id")).toEqual(original);
        expect(await WorkoutSession.collection.find({}).toArray()).toEqual([workout]);
    } finally {
        vi.unstubAllEnvs();
        await mongoose.disconnect();
        await local.stop();
    }
});
