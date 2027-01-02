import { canInitializeDatabase, isReleaseDatabase } from "./production.ts";
import mongoose from "mongoose";
import Profile from "../models/profile.model.ts";
import BodyMeasurement from "../models/bodyMeasurement.model.ts";
import Exercise from "../models/exercise.model.ts";
import WorkoutPlan, { WorkoutProgram } from "../models/workoutPlan.model.ts";
import WorkoutSession from "../models/workoutSession.model.ts";
import { exerciseSeed } from "../seeds/exercise.seed.ts";

// Never run development migrations, replace existing records or drop indexes at startup.
export async function prepareReleaseDatabase() {
    const db = mongoose.connection.db;
    if (!db || !isReleaseDatabase(db.databaseName) || process.env.NODE_ENV !== "production") {
        throw Error("Unexpected release database");
    }
    // The existing V2 database must already contain the full catalog.
    if (canInitializeDatabase(db.databaseName) && process.env.INITIALIZE_EMPTY_DB === "yes" &&
        !(await db.listCollections({}, { nameOnly: true }).hasNext())) {
        await Exercise.createIndexes();
        await Exercise.insertMany(exerciseSeed);
    }
    const expected = exerciseSeed.map(e => e.slug);
    if (await Exercise.countDocuments({ slug: { $in: expected } }) !== expected.length ||
        (await Exercise.distinct("slug", { slug: { $in: expected } })).length !== expected.length) {
        throw Error("Incomplete catalog. Verify the database before retrying.");
    }
    for (const model of [Profile, BodyMeasurement, WorkoutSession, WorkoutPlan, WorkoutProgram, Exercise])
        await model.createIndexes();
}
