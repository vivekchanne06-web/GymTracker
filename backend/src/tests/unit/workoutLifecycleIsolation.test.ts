import { beforeEach, describe, expect, it, vi } from "vitest";

import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    getActiveWorkout,
    startWorkout,
    skipTodayWorkout,
    cancelWorkout,
    finishWorkout
} from "../../services/workoutSession/session.service.ts";

import {
    getEditableSession
} from "../../services/workoutSession/session.helpers.ts";

import {
    WorkoutStatus
} from "../../types/workoutSession.types.ts";


vi.mock("../../models/workoutSession.model.ts", () => ({
    default: {
        findOne: vi.fn(),
        create: vi.fn()
    }
}));

vi.mock("../../services/workoutSession/session.helpers.ts", () => ({
    getEditableSession: vi.fn()
}));


const USER_A = "507f1f77bcf86cd799439011";
const USER_B = "507f1f77bcf86cd799439012";
const SESSION_ID = "507f1f77bcf86cd799439013";


const mockFindOne = (
    result: unknown
) => {
    const lean = vi.fn().mockResolvedValue(result);
    const sort = vi.fn().mockReturnValue({ lean });

    vi.mocked(WorkoutSession.findOne).mockReturnValue(
        { sort } as unknown as ReturnType<
            typeof WorkoutSession.findOne
        >
    );

    return { sort, lean };
};


describe("Workout lifecycle isolation", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });


    it("retrieves only the authenticated user's active workout", async () => {
        const session = {
            _id: SESSION_ID,
            userId: USER_A,
            status: WorkoutStatus.IN_PROGRESS
        };

        const { sort } = mockFindOne(session);

        const result = await getActiveWorkout(USER_A);

        expect(WorkoutSession.findOne).toHaveBeenCalledWith({
            userId: USER_A,
            status: WorkoutStatus.IN_PROGRESS
        });

        expect(sort).toHaveBeenCalledWith({
            startedAt: -1
        });

        expect(result).toEqual(session);
    });


    it("uses separate ownership filters for different users", async () => {
        mockFindOne(null);

        await getActiveWorkout(USER_A);
        await getActiveWorkout(USER_B);

        expect(WorkoutSession.findOne).toHaveBeenNthCalledWith(
            1,
            {
                userId: USER_A,
                status: WorkoutStatus.IN_PROGRESS
            }
        );

        expect(WorkoutSession.findOne).toHaveBeenNthCalledWith(
            2,
            {
                userId: USER_B,
                status: WorkoutStatus.IN_PROGRESS
            }
        );
    });


    it("returns null when the user has no active workout", async () => {
        mockFindOne(null);

        await expect(
            getActiveWorkout(USER_B)
        ).resolves.toBeNull();
    });


    it("rejects an invalid user identity", async () => {
        await expect(
            getActiveWorkout("invalid-user")
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
    });


    it("rejects a missing user identity", async () => {
        await expect(
            getActiveWorkout(undefined as unknown as string)
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
    });


    it("resumes the authenticated user's existing workout", async () => {
        const session = {
            _id: SESSION_ID,
            userId: USER_A,
            status: WorkoutStatus.IN_PROGRESS
        };

        mockFindOne(session);

        const result = await startWorkout(USER_A);

        expect(result).toEqual(session);

        expect(WorkoutSession.findOne).toHaveBeenCalledWith({
            userId: USER_A,
            status: WorkoutStatus.IN_PROGRESS
        });

        expect(WorkoutSession.create).not.toHaveBeenCalled();
    });


    it("rejects starting a workout without a valid identity", async () => {
        await expect(
            startWorkout("")
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
        expect(WorkoutSession.create).not.toHaveBeenCalled();
    });


    it("rejects skipping a workout without a valid identity", async () => {
        await expect(
            skipTodayWorkout("invalid-user")
        ).rejects.toThrow("Invalid user identity");

        expect(WorkoutSession.findOne).not.toHaveBeenCalled();
        expect(WorkoutSession.create).not.toHaveBeenCalled();
    });


    it("passes ownership information when cancelling a workout", async () => {
        vi.mocked(getEditableSession).mockRejectedValue(
            new Error("Workout session not found")
        );

        await expect(
            cancelWorkout(USER_B, SESSION_ID)
        ).rejects.toThrow("Workout session not found");

        expect(getEditableSession).toHaveBeenCalledWith(
            USER_B,
            SESSION_ID
        );
    });


    it("passes ownership information when finishing a workout", async () => {
        vi.mocked(getEditableSession).mockRejectedValue(
            new Error("Workout session not found")
        );

        await expect(
            finishWorkout(USER_B, SESSION_ID)
        ).rejects.toThrow("Workout session not found");

        expect(getEditableSession).toHaveBeenCalledWith(
            USER_B,
            SESSION_ID
        );
    });


    it("propagates database errors", async () => {
        vi.mocked(WorkoutSession.findOne).mockImplementation(() => {
            throw new Error("Database unavailable");
        });

        await expect(
            getActiveWorkout(USER_A)
        ).rejects.toThrow("Database unavailable");
    });

});