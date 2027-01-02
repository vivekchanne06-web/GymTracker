import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import Model from "../../models/aiRecommendation.model.ts";
import { currentRecommendation, recommendationHistory, recommendationVersion } from "../../services/ai/recommendationRead.service.ts";
import { resolveUpcomingAIWorkout } from "../../services/ai/workoutTarget.ts";
import { syntheticOwner as owner, syntheticTarget as target, syntheticResult } from "../fixtures/aiRecommendation.fixture.ts";
vi.mock("../../services/ai/workoutTarget.ts", async importOriginal => ({
    ...await importOriginal<typeof import("../../services/ai/workoutTarget.ts")>(),
    resolveUpcomingAIWorkout: vi.fn(),
}));
const historyId = new Types.ObjectId();
const row = {
    _id: historyId, userId: new Types.ObjectId(owner), programId: new Types.ObjectId(target.programId),
    dayId: new Types.ObjectId(target.dayId), scheduledDate: target.scheduledDate, updatedAt: new Date(),
    currentVersion: 1, attemptNumber: 2, attempt: { id: "private-attempt-id", state: "running", expiresAt: new Date(0) },
    revisions: [{ ...syntheticResult(), version: 1, contextFingerprint: "private-digest", consent: { revision: 1 } }],
    decisionSequence: 1, decisions: [{ version: 1, sequence: 1, action: "reject", target: { kind: "exercise", slotIndex: 0, optionIndex: 0 } }],
};
beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(resolveUpcomingAIWorkout).mockResolvedValue({ target } as never);
    vi.spyOn(Model.collection, "findOne").mockResolvedValue(row as never);
});
describe("private recommendation read service", () => {
    it("resolves only the server's upcoming occurrence and exposes local history requiring a fresh check-in", async () => {
        const r = await currentRecommendation(owner);
        expect(r.target).toEqual(target);
        expect(r.history).toMatchObject({ historyId: String(historyId), attemptState: "expired",
            decisionSequence: 1, requiresFreshCheckIn: true, decisions: [{ action: "reject", selected: false }] });
        expect(JSON.stringify(r)).not.toMatch(/private-attempt-id|private-digest|"consent"|"userId"/);
        expect(Model.collection.findOne).toHaveBeenCalledWith(expect.objectContaining({ userId: new Types.ObjectId(owner),
            programId: new Types.ObjectId(target.programId), dayId: new Types.ObjectId(target.dayId) }), expect.anything());
        vi.mocked(Model.collection.findOne).mockResolvedValueOnce(null);
        expect((await currentRecommendation(owner)).history).toBeNull();
    });
    it("reads one explicit owned version, bounds decisions, and reports missing and storage failures", async () => {
        await recommendationVersion(owner, String(historyId), { version: "1" });
        expect(Model.collection.findOne).toHaveBeenCalledWith({ userId: new Types.ObjectId(owner), _id: historyId, "revisions.version": 1 },
            expect.objectContaining({ projection: expect.objectContaining({ revisions: { $elemMatch: { version: 1 } } }) }));
        await expect(recommendationVersion(owner, "bad", {})).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        await expect(recommendationVersion(owner, String(historyId), { version: ["1", "2"] })).rejects.toMatchObject({ code: "INVALID_GENERATION_REQUEST" });
        vi.mocked(Model.collection.findOne).mockResolvedValueOnce(null);
        await expect(recommendationVersion(owner, String(historyId), {})).rejects.toMatchObject({ code: "DECISION_NOT_FOUND" });
        vi.mocked(Model.collection.findOne).mockRejectedValueOnce(new Error("private data"));
        await expect(recommendationVersion(owner, String(historyId), {})).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE" });
    });
    it("uses bounded cursor summaries and never reads all revisions for a list", async () => {
        const toArray = vi.fn().mockResolvedValue([row, { ...row, _id: new Types.ObjectId() }]);
        const limit = vi.fn().mockReturnValue({ toArray });
        const sort = vi.fn().mockReturnValue({ limit });
        const find = vi.spyOn(Model.collection, "find").mockReturnValue({ sort } as never);
        const cursor = String(new Types.ObjectId());
        const r = await recommendationHistory(owner, { limit: "1", before: cursor });
        expect(find).toHaveBeenCalledWith({ userId: new Types.ObjectId(owner), _id: { $lt: new Types.ObjectId(cursor) } },
            expect.objectContaining({ projection: expect.not.objectContaining({ revisions: expect.anything() }) }));
        expect(sort).toHaveBeenCalledWith({ _id: -1 });
        expect(limit).toHaveBeenCalledWith(2);
        expect(r.entries).toHaveLength(1);
        expect(r.nextCursor).toBe(String(historyId));
        expect(JSON.stringify(r)).not.toContain("revisions");
        for (const input of [{ owner: "other" }, { limit: "31" }, { before: "bad" }, { limit: "0" }])
            await expect(recommendationHistory(owner, input)).rejects.toMatchObject({ code: "INVALID_GENERATION_REQUEST" });
    });
});
