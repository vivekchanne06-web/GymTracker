// Standalone disposable child process: no test hooks, real API/auth, no provider
// calls. Refuse every URI except the exact synthetic loopback database.
import mongoose from "mongoose";
import app from "../../src/app.ts";
const uri = new URL(process.env.GT_SYNTHETIC_MONGO_URI ?? "");
if (uri.protocol !== "mongodb:" || uri.hostname !== "127.0.0.1" ||
    uri.username || uri.password || uri.pathname !== "/GymTracker_Performance_Synthetic") {
    throw new Error("Restart probe refused a non-synthetic MongoDB URI");
}
await mongoose.connect(uri.toString(), { dbName: "GymTracker_Performance_Synthetic", autoIndex: false, autoCreate: false });
const server = app.listen(0, "127.0.0.1", () => process.send?.({ port: server.address().port }));
