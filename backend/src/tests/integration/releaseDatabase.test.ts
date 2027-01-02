import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { expect, it, vi } from "vitest";
import { prepareReleaseDatabase } from "../../config/releaseDatabase.ts";
import { workoutProgramsReady } from "../../migrations/workoutPrograms.ts";
import { workoutSessionIndexesReady } from "../../migrations/workoutSessions.ts";
import { ownershipReady } from "../../migrations/ownership.ts";
import Exercise from "../../models/exercise.model.ts";

it("only bootstraps an explicitly enabled empty release database and preserves the catalog on restart", async () => {
    const local = await MongoMemoryServer.create();
    try {
        await mongoose.connect(local.getUri("gymtracker_v2_prod"), { autoIndex: false, autoCreate: false });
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
