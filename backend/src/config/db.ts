import dns from "node:dns";
import mongoose from "mongoose";
import { productionDatabase } from "./production.ts";

const ALLOWED_DATABASE = "gymtracker_v2_dev";

const connectDB = async (server = false): Promise<void> => {
    const uri = process.env.MONGO_URI;

    if (!uri) {
        throw new Error("MONGO_URI is missing");
    }

    // Validate MongoDB connection string
    let parsedUri: URL;

    try {
        parsedUri = new URL(uri);
    } catch {
        throw new Error("Invalid MongoDB connection URI");
    }

    if (
        parsedUri.protocol !== "mongodb:" &&
        parsedUri.protocol !== "mongodb+srv:"
    ) {
        throw new Error("Invalid MongoDB protocol");
    }

    // Validate database before connecting
    const databaseName = parsedUri.pathname.slice(1);

    const production = process.env.NODE_ENV === "production";
    if (production && !server) throw Error("Production migration or seed blocked");
    const expected = production ? productionDatabase(parsedUri) : ALLOWED_DATABASE;
    if (databaseName !== expected) {
        throw new Error(
            `Database connection blocked. Expected ${ALLOWED_DATABASE}`
        );
    }

    // Retain the local SRV workaround without overriding production DNS.
    if (!production && parsedUri.protocol === "mongodb+srv:") dns.setServers(["1.1.1.1", "8.8.8.8"]);

    await mongoose.connect(uri, {
        dbName: expected,
        ...(production ? { tls: true } : {}),
        autoIndex: false,
        autoCreate: false
    });

    // Verify actual connected database
    if (mongoose.connection.name !== expected) {
        await mongoose.disconnect();

        throw new Error("Unexpected database connection");
    }

    console.log("MongoDB connected successfully");
    console.log("Connected database:", mongoose.connection.name);
};

export default connectDB;