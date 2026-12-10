import { describe, it, expect } from "vitest";

import mongoose from "mongoose";

// Register database lifecycle hooks
import "../setup.ts";


describe("Test Database", () => {

    it("should connect to the temporary database", () => {

        expect(mongoose.connection.readyState).toBe(1);

    });


    it("should use the correct test database", () => {

        expect(mongoose.connection.name)
            .toBe("GymTracker_Automated_Test");

    });


    it("should insert and retrieve a document", async () => {

        const collection =
            mongoose.connection.db!.collection("test_records");

        await collection.insertOne({
            name: "Test Workout",
            completed: true
        });

        const result = await collection.findOne({
            name: "Test Workout"
        });

        expect(result).not.toBeNull();

        expect(result?.completed).toBe(true);

    });


    it("should start with an empty collection", async () => {

        const collection =
            mongoose.connection.db!.collection("test_records");

        const count = await collection.countDocuments();

        expect(count).toBe(0);

    });

});