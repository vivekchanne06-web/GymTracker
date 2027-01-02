import { WorkoutStatus, type IWorkoutFeedback, type IWorkoutSession } from "../../types/workoutSession.types.ts";
import { assertWorkoutVersion, getOwnedSession } from "./session.helpers.ts";

function rating(value: unknown, name: string, min: number, max: number): number | undefined {
    if (value === null) return undefined;
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
        throw new Error(`Invalid workout feedback ${name}`);
    }
    return value;
}

function note(value: unknown, limit: number) {
    if (value === null || value === undefined) return undefined;
    if (typeof value !== "string" || value.length > limit) throw new Error("Invalid workout feedback notes");
    return value.trim() || undefined;
}

function discomfort(value: unknown, exercises: IWorkoutSession["exercises"]): IWorkoutFeedback["discomfort"] {
    if (value === null) return undefined;
    if (!Array.isArray(value) || value.length > 20) throw new Error("Invalid workout feedback discomfort");
    return value.map(item => {
        const slug = item?.exerciseSlug;
        if (typeof slug !== "string" || !exercises.some(exercise => exercise.exerciseSlug === slug) ||
            item.severity === null || Object.keys(item).some(key => !["exerciseSlug", "severity", "notes"].includes(key))) {
            throw new Error("Invalid workout feedback discomfort");
        }
        return { exerciseSlug: slug, severity: rating(item.severity, "severity", 0, 10)!, notes: note(item.notes, 500) };
    });
}

export async function updateWorkoutFeedback(
    userId: string, sessionId: string, body: unknown, version?: number
) {
    const session = await getOwnedSession(userId, sessionId);
    if (![WorkoutStatus.IN_PROGRESS, WorkoutStatus.COMPLETED, WorkoutStatus.PARTIAL].includes(session.status)) {
        throw new Error("Workout feedback is unavailable for this status");
    }
    assertWorkoutVersion(session, version);
    if (body === null) {
        session.feedback = undefined;
    } else {
        if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid workout feedback");
        const feedback: IWorkoutFeedback = { ...session.toObject().feedback };
        for (const [field, value] of Object.entries(body)) {
            switch (field) {
                case "difficulty":
                case "energy":
                case "fatigue":
                    feedback[field] = rating(value, field, 1, 5);
                    break;
                case "completionPercent":
                    feedback.completionPercent = rating(value, field, 0, 100);
                    break;
                case "notes":
                    feedback.notes = note(value, 2000);
                    break;
                case "discomfort":
                    feedback.discomfort = discomfort(value, session.exercises);
                    break;
                default:
                    throw new Error("Invalid workout feedback field");
            }
        }
        session.feedback = feedback;
    }
    await session.save();
    return session.toObject();
}
