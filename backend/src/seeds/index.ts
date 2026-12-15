import mongoose from "mongoose";
import Exercise from "../models/exercise.model.ts";
import WorkoutPlan from "../models/workoutPlan.model.ts";

import { exerciseSeed } from "./exercise.seed.ts";
import { workoutPlanSeed } from "./workoutPlan.seed.ts";

import "dotenv/config";
import connectDB from "../config/db.ts";
// Keep your existing connectDB import here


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
const seedWorkoutPlans = async () => {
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
};


// Execute database seeding
const seedDatabase = async () => {
    try {
        await connectDB();

        // Additional safety check before modifying records
        if (mongoose.connection.name !== "gymtracker_v2_dev") {
            throw new Error("Seeding blocked: unexpected database");
        }

        console.log("Seeding database:", mongoose.connection.name);

        await seedExercises();
        await seedWorkoutPlans();

        // Verify inserted records
        const exerciseCount = await Exercise.countDocuments();
        const planCount = await WorkoutPlan.countDocuments();

        console.log("Total exercises:", exerciseCount);
        console.log("Total workout plans:", planCount);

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