import mongoose from "mongoose";
import Exercise from "../models/exercise.model.ts";

import { exerciseSeed } from "./exercise.seed.ts";

import "dotenv/config";
import connectDB from "../config/db.ts";


// Seed exercise library
const seedExercises = async () => {
    for (const exercise of exerciseSeed) {
        await Exercise.updateOne(
            { slug: exercise.slug },
            { $set: exercise },
            {
                upsert: true,
                runValidators: true
            }
        );
    }

    console.log(
        `Successfully seeded ${exerciseSeed.length} exercises`
    );
};


// Seed workout plans
const seedDatabase = async () => {
    try {
        await connectDB();

        // Additional safety check before modifying records
        if (mongoose.connection.name !== "gymtracker_v2_dev") {
            throw new Error("Seeding blocked: unexpected database");
        }

        console.log("Seeding database:", mongoose.connection.name);

        await seedExercises();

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