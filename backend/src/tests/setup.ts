import mongoose from "mongoose";

import { MongoMemoryServer } from "mongodb-memory-server";

import {beforeAll,afterEach,afterAll} from "vitest";


let mongoServer: MongoMemoryServer | undefined;


// Start temporary MongoDB before running tests
beforeAll(async () => {

    // Prevent using an existing database connection
    if (mongoose.connection.readyState !== 0) {
        throw new Error("Unexpected existing database connection");
    }

    mongoServer = await MongoMemoryServer.create();

    const mongoUri = mongoServer.getUri();

    await mongoose.connect(mongoUri, {
        dbName: "GymTracker_Automated_Test"
    });

});


// Clean test records after every test
afterEach(async () => {

    if (!mongoServer || mongoose.connection.readyState !== 1) {
        return;
    }

    // Safety check before deleting records
    if (mongoose.connection.name !== "GymTracker_Automated_Test") {
        throw new Error("Unexpected database during test cleanup");
    }

    const collections = await mongoose.connection.db!.collections();

    for (const collection of collections) {

        await collection.deleteMany({});

    }

});


// Disconnect and stop temporary MongoDB
afterAll(async () => {

    if (mongoServer) {

        try {

            await mongoose.disconnect();

        } finally {

            await mongoServer.stop();

        }

    }

});