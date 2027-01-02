import { beforeEach, describe, expect, it, vi } from "vitest";

import type { HydratedDocument } from "mongoose";

import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    getEditableSession
} from "../../services/workoutSession/session.helpers.ts";

import {
    WorkoutStatus,
    type IWorkoutSession
} from "../../types/workoutSession.types.ts";


type WorkoutSessionDocument = HydratedDocument<IWorkoutSession>;


vi.mock("../../models/workoutSession.model.ts", () => ({
    default: {
        findOne: vi.fn()
    }
}));


const USER_A = "507f1f77bcf86cd799439011";
const USER_B = "507f1f77bcf86cd799439012";

const SESSION_ID = "507f1f77bcf86cd799439013";


describe("Workout session helper isolation", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });


    it("queries a session using both session ID and user ID", async () => {
        vi.mocked(WorkoutSession.findOne).mockResolvedValue({
            status: WorkoutStatus.IN_PROGRESS
        } as unknown as WorkoutSessionDocument);

        await getEditableSession(USER_A, SESSION_ID);

        expect(WorkoutSession.findOne).toHaveBeenCalledWith({
            _id: SESSION_ID,
            userId: USER_A
        });
    });


    it("allows the owner to access an active workout", async () => {
        const session = {
            _id: SESSION_ID,
            userId: USER_A,
            status: WorkoutStatus.IN_PROGRESS
        } as unknown as WorkoutSessionDocument;

        vi.mocked(WorkoutSession.findOne)
            .mockResolvedValue(session);

        const result = await getEditableSession(
            USER_A,
            SESSION_ID
        );

        expect(result).toEqual(session);
    });


    it("rejects access when another user owns the session", async () => {
        vi.mocked(WorkoutSession.findOne)
            .mockResolvedValue(null);

        await expect(
            getEditableSession(USER_B, SESSION_ID)
        ).rejects.toThrow("Workout session not found");

        expect(WorkoutSession.findOne).toHaveBeenCalledWith({
            _id: SESSION_ID,
            userId: USER_B
        });
    });


    it("rejects a nonexistent session", async () => {
        vi.mocked(WorkoutSession.findOne)
            .mockResolvedValue(null);

        await expect(
            getEditableSession(USER_A, SESSION_ID)
        ).rejects.toThrow("Workout session not found");
    });


    it("rejects an invalid user ID before querying", async () => {
        await expect(
            getEditableSession("invalid-user", SESSION_ID)
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
    });


    it("rejects an empty user ID before querying", async () => {
        await expect(
            getEditableSession("", SESSION_ID)
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
    });


    it("rejects a missing user ID before querying", async () => {
        await expect(
            getEditableSession(
                undefined as unknown as string,
                SESSION_ID
            )
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
    });


    it("rejects an invalid session ID before querying", async () => {
        await expect(
            getEditableSession(USER_A, "invalid-session")
        ).rejects.toThrow("Invalid workout session ID");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
    });


    it.each([
        WorkoutStatus.COMPLETED,
        WorkoutStatus.CANCELLED,
        WorkoutStatus.SKIPPED
    ])("rejects modification of a %s workout", async (status) => {
        vi.mocked(WorkoutSession.findOne).mockResolvedValue({
            status
        } as unknown as WorkoutSessionDocument);

        await expect(
            getEditableSession(USER_A, SESSION_ID)
        ).rejects.toThrow(
            "Only active workouts can be modified"
        );
    });


    it("propagates database errors", async () => {
        vi.mocked(WorkoutSession.findOne)
            .mockRejectedValue(new Error("Database unavailable"));

        await expect(
            getEditableSession(USER_A, SESSION_ID)
        ).rejects.toThrow("Database unavailable");
    });

});