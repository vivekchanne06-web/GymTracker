import { model, Schema } from "mongoose";

const schema = new Schema({
    userId: { type: Schema.Types.ObjectId, required: true },
    localDate: { type: String, required: true },
    timezone: { type: String, required: true },
    source: { type: String, required: true, enum: ["manual"] },
    steps: Number,
    distanceMeters: Number,
    activeMinutes: Number,
}, { timestamps: true, strict: "throw" });

schema.index({ userId: 1, localDate: -1, source: 1 }, { unique: true });
export default model("DailyActivity", schema);
