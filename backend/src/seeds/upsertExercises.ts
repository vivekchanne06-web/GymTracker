import Exercise from "../models/exercise.model.ts";
import { exerciseSeed } from "./exercise.seed.ts";

/** Upsert by permanent slug: preserve existing IDs and history. */
export async function upsertExerciseCatalog() {
    for (const exercise of exerciseSeed) {
        const { slug, ...metadata } = exercise;
        await Exercise.updateOne({ slug }, { $set: metadata, $setOnInsert: { slug } },
            { upsert: true, runValidators: true });
    }
}
