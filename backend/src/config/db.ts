import mongoose from "mongoose";
import dns from "node:dns";

const ALLOWED_DATABASE = "gymtracker_v2_dev";

const connectDB = async (): Promise<void> => {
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

    if (databaseName !== ALLOWED_DATABASE) {
        throw new Error(
            `Database connection blocked. Expected ${ALLOWED_DATABASE}`
        );
    }

    dns.setServers(["1.1.1.1", "8.8.8.8"]);

    await mongoose.connect(uri, {
        dbName: ALLOWED_DATABASE,
        autoIndex: false,
        autoCreate: false
    });

    // Verify actual connected database
    if (mongoose.connection.name !== ALLOWED_DATABASE) {
        await mongoose.disconnect();

        throw new Error("Unexpected database connection");
    }

    console.log("MongoDB connected successfully");
    console.log("Connected database:", mongoose.connection.name);
};

export default connectDB;