import mongoose, { Schema } from "mongoose";
import { AIProviderError } from "../ai/provider.ts";

const usage = new Schema({
    _id: { type: String, required: true },
    calls: [{ at: { type: Date, required: true }, token: String, _id: false }],
    expires: { type: Date, expires: 0 },
});
export const Usage = mongoose.model("GenerationWindow", usage);
const day = 86400000;
export async function remaining(owner: string) {
    const cutoff = Date.now() - day;
    const rows = await Usage.find({ _id: { $in: [owner, "shared"] } }).lean();
    const left = (id: string, limit: number) =>
        limit - (rows.find((r) => r._id === id)?.calls.filter((t) => +t.at > cutoff).length ?? 0);
    return Math.max(0, Math.min(left(owner, 5), left("shared", 60)));
}

// Atomic rolling window.
async function take(id: string, limit: number, now: Date, token: string) {
    const recent = {
        $filter: { input: { $ifNull: ["$calls", []] }, cond: { $gt: ["$$this.at", new Date(+now - day)] } },
    };
    try {
        await Usage.updateOne({ _id: id }, { $setOnInsert: { calls: [] } }, { upsert: true });
        const result = await Usage.updateOne(
            { _id: id, $expr: { $lt: [{ $size: recent }, limit] } },
            [
                {
                    $set: {
                        calls: { $concatArrays: [recent, [{ at: now, token }]] },
                        expires: new Date(+now + day * 2),
                    },
                },
            ],
            { updatePipeline: true },
        );
        if (!result.matchedCount) throw new AIProviderError("RATE_LIMITED");
    } catch (error) {
        if (error instanceof AIProviderError) throw error;
        throw new AIProviderError("UNAVAILABLE");
    }
}
export async function reserve(owner?: string) {
    const now = new Date();
    const token = new mongoose.Types.ObjectId().toHexString();
    if (owner) await take(owner, 5, now, token);
    try {
        await take("shared", 60, now, token);
    } catch (error) {
        if (owner) await Usage.updateOne({ _id: owner }, { $pull: { calls: { token } } });
        throw error;
    }
}

const entry = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, required: true },
        revision: Number,
        question: String,
        key: String,
        state: String,
        result: Schema.Types.Mixed,
        expires: { type: Date, expires: 0 },
    },
    { timestamps: true },
);
entry.index({ key: 1 }, { unique: true });
entry.index({ userId: 1, revision: 1, createdAt: -1 });
export const Entry = mongoose.model("CoachEntry", entry);
