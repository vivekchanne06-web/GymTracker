import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";

import connectDB from "../config/db.ts";

import Exercise from "../models/exercise.model.ts";
import WorkoutPlan from "../models/workoutPlan.model.ts";

import { exerciseSeed } from "./exercise.seed.ts";
import { workoutPlanSeed } from "./workoutPlan.seed.ts";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const seedDatabase = async () => {
    try {
        await connectDB();

        // Seed exercises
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

        // Seed workout plans
        for (const plan of workoutPlanSeed) {
            await WorkoutPlan.updateOne(
                { split: plan.split },
                { $set: plan },
                {
                    upsert: true,
                    runValidators: true
                }
            );
        }

        console.log(
            `Successfully seeded ${workoutPlanSeed.length} workout plans`
        );

        console.log("Database seeding completed successfully");

    } catch (error) {
        console.error("Database seeding failed:", error);
        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
};

await seedDatabase();