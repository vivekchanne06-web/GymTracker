import mongoose from "mongoose";
import Exercise from "../models/exercise.model.ts";

import { exerciseSeed } from "./exercise.seed.ts";
import { upsertExerciseCatalog } from "./upsertExercises.ts";

import "dotenv/config";
import connectDB from "../config/db.ts";


// Seed shared exercise catalog
const seedDatabase = async () => {
    try {
        await connectDB();

        // Additional safety check before modifying records
        if (mongoose.connection.name !== "gymtracker_v2_dev") {
            throw new Error("Seeding blocked: unexpected database");
        }

        console.log("Seeding database:", mongoose.connection.name);

        await upsertExerciseCatalog();
        console.log(`Successfully seeded ${exerciseSeed.length} exercises`);

        // Verify inserted records
        const exerciseCount = await Exercise.countDocuments();

        console.log("Total exercises:", exerciseCount);

        console.log("Database seeding completed successfully");

    } catch (error) {
        console.error("Database seeding failed");

        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
};

// Start seeding
await seedDatabase();