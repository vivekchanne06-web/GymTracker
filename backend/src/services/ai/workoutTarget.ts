import { isObjectIdOrHexString } from "mongoose";
import { getProfile } from "../profile.service.ts";
import { getCurrentWorkoutSchedule, getNextScheduledWorkout } from "../workoutSchedule.service.ts";

export type AIWorkoutTarget = Readonly<{
    programId: string;
    dayId: string;
    planVersion: number;
    scheduledDate: string;
}>;

export function sameAIWorkoutTarget(a: AIWorkoutTarget, b: AIWorkoutTarget): boolean {
    return a.programId === b.programId && a.dayId === b.dayId &&
        a.planVersion === b.planVersion && a.scheduledDate === b.scheduledDate;
}

export class AIContextError extends Error {
    constructor(readonly code: "INVALID_OWNER" | "NO_UPCOMING_WORKOUT" | "EXERCISE_UNAVAILABLE" | "CONTEXT_TOO_LARGE" | "CONTEXT_UNAVAILABLE") {
        super("Workout recommendation context is unavailable.");
        this.name = "AIContextError";
    }
}

// Shared lightweight owner-scoped target resolution. No exercise history scans,
// provider calls, or client-supplied target lookups. Both check-in and context
// building use the same scheduler and versioned identity.
export async function resolveUpcomingAIWorkout(owner: string, now = new Date()) {
    if (!isObjectIdOrHexString(owner)) throw new AIContextError("INVALID_OWNER");
    try {
        const profile = await getProfile(owner);
        if (!profile) throw new AIContextError("NO_UPCOMING_WORKOUT");
        const current = await getCurrentWorkoutSchedule(owner, now, profile);
        const next = await getNextScheduledWorkout(owner, now, current);
        if (!next || !current.program || String(current.program.userId) !== owner ||
            String(current.program._id) !== String(next.programId))
            throw new AIContextError("NO_UPCOMING_WORKOUT");
        if (!next.day.exercises.some(slot => slot.options.length > 0) && !next.day.cardio?.options.length)
            throw new AIContextError("NO_UPCOMING_WORKOUT");

        const target: AIWorkoutTarget = {
            programId: String(next.programId), dayId: String(next.day._id),
            planVersion: current.program.version, scheduledDate: next.date,
        };
        return { profile, current: { ...current, program: current.program }, next, target };
    } catch (error) {
        if (error instanceof AIContextError) throw error;
        throw new AIContextError("CONTEXT_UNAVAILABLE");
    }
}
