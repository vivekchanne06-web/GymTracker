import mongoose from "mongoose";
import dns from "node:dns";

const connectDB = async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) {
        throw new Error("MONGO_URI is Missing in the .env file");
    }
    dns.setServers(["1.1.1.1", "8.8.8.8"]);
    await mongoose.connect(uri)
    console.log("MongoDB connected successfully");
    console.log("Connected database:", mongoose.connection.name);
};

export default connectDB;