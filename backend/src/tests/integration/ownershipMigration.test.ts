import Profile from "../../models/profile.model.ts";
import BodyMeasurement from "../../models/bodyMeasurement.model.ts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { migrateOwnership, ownershipReady } from "../../migrations/ownership.ts";
import User from "../../models/user.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";

let mongo: MongoMemoryServer;
beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri("gymtracker_v2_dev"), { autoIndex: false, autoCreate: false });
});
afterAll(async () => { await mongoose.disconnect(); await mongo?.stop(); });

it("preserves IDs, links and other owners across preview, apply and repeat", async () => {
    const owner = await User.create({ googleId: "legacy", email: "owner@example.org", name: "Owner", emailVerifiedAt: new Date() });
    const other = await User.create({ googleId: "other", email: "other@example.org", name: "Other", emailVerifiedAt: new Date() });
    const planId = new Types.ObjectId();
    const workoutId = new Types.ObjectId();
    const plans = WorkoutPlan.collection;
    const workouts = WorkoutSession.collection;
    const profile = await Profile.collection.insertOne({ name: "Legacy", onboardingCompleted: true });
    const record = await BodyMeasurement.collection.insertOne({ weight: 80 });
    await plans.insertOne({ _id: planId, day: 1 });
    await plans.insertOne({ userId: other._id, day: 2 });
    await plans.createIndex({ day: 1 }, { unique: true });
    await workouts.insertOne({ _id: workoutId, workoutPlanId: planId, status: "Completed" });
    await workouts.createIndex({ status: 1 }, {
        name: "unique_active_workout", unique: true, partialFilterExpression: { status: "In Progress" }
    });
    expect(await ownershipReady()).toBe(false);
    await expect(migrateOwnership(true)).rejects.toThrow();
    await expect(migrateOwnership(true, String(owner._id), "wrong")).rejects.toThrow();
    await migrateOwnership(false, String(owner._id), "legacy");
    expect(await plans.findOne({ _id: planId })).not.toHaveProperty("userId");
    for (let run = 0; run < 2; run++) {
        await migrateOwnership(true, String(owner._id), "legacy");
        expect(await plans.countDocuments()).toBe(2);
        expect(await plans.countDocuments({ userId: other._id })).toBe(1);
        expect(await workouts.findOne({ _id: workoutId })).toMatchObject({ workoutPlanId: planId, userId: owner._id });
    }
    expect(await ownershipReady()).toBe(true);
    expect(await Profile.collection.findOne({ _id: profile.insertedId })).toMatchObject({
        name: "Legacy", userId: owner._id, onboardingCompleted: true, preferences: { restDays: [0] }
    });
    expect(await BodyMeasurement.collection.findOne({ _id: record.insertedId })).toMatchObject({
        weight: 80, userId: owner._id
    });
    expect((await workouts.indexes()).map(index => index.name)).not.toContain("unique_active_workout");
    const indexes = (await plans.indexes()).map(index => index.name);
    expect(indexes).toContain("unique_user_legacy_workout_day");
    expect(indexes).not.toContain("day_1");
});
