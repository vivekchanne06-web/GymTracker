import WorkoutSession from "../models/workoutSession.model.ts";

import { WorkoutStatus } from "../types/workoutSession.types.ts";


// Get paginated workout history
export const getWorkoutHistory = async (
    userId: string, page: number = 1,
    limit: number = 10,
    status: WorkoutStatus = WorkoutStatus.COMPLETED
) => {
    // Validate pagination
    if (!Number.isInteger(page) || page < 1) {
        throw new Error("Invalid page number");
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new Error("Invalid page limit");
    }

    // Validate workout status
    if (
        status !== WorkoutStatus.COMPLETED &&
        status !== WorkoutStatus.SKIPPED &&
        status !== WorkoutStatus.CANCELLED
    ) {
        throw new Error("Invalid workout history status");
    }

    const filter = { userId, status };

    const skip = (page - 1) * limit;

    // Fetch workout history and total count concurrently
    const [workouts, total] = await Promise.all([
        WorkoutSession.find(filter)
            .select(
                "planName split day status startedAt completedAt notes skipReason"
            )
            .sort({ startedAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        WorkoutSession.countDocuments(filter)
    ]);

    return {
        workouts,

        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPreviousPage: page > 1
        }
    };
};


// Get complete details of an individual workout
export const getWorkoutById = async (
    userId: string, sessionId: string
) => {
    const session = await WorkoutSession.findOne({ _id: sessionId, userId }).lean();

    if (!session) {
        throw new Error("Workout session not found");
    }

    return session;
};