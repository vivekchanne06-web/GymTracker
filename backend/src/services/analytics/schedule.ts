import Profile from "../../models/profile.model.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import type { ScheduleEpoch } from "../../types/profile.types.ts";
import { getLocalDate } from "../../utils/workoutDate.ts";

// Keep changes on the owning profile. Missing earlier epochs remain unknown.
export async function captureSchedule(userId: string, affectedProgram?: string) {
    const profile = await Profile.findOne({ userId })
        .select("preferences activeWorkoutPlanId trainingDaysPerWeek")
        .lean();
    if (!profile || (affectedProgram && String(profile.activeWorkoutPlanId) !== affectedProgram)) return;
    const program = profile.activeWorkoutPlanId
        ? await WorkoutProgram.findOne({
              userId,
              _id: profile.activeWorkoutPlanId,
              isArchived: false,
              isDraft: false,
              schemaVersion: 2,
          })
              .select("schedule version")
              .lean()
        : null;
    const timezone = profile.preferences?.timezone ?? "Asia/Kolkata";
    const recordedAt = new Date();
    const snapshot: ScheduleEpoch = {
        recordedAt,
        effectiveDate: getLocalDate(timezone, recordedAt),
        timezone,
        restDays: profile.preferences?.restDays ?? [],
        target: profile.trainingDaysPerWeek ?? 3,
        programId: program?._id,
        version: program?.version,
        mode: program?.schedule.mode,
        weekdays: program?.schedule.weekdays.map((item) => item.weekday) ?? [],
        paused: program?.schedule.paused ?? false,
    };
    await Profile.updateOne(
        { userId, activeWorkoutPlanId: profile.activeWorkoutPlanId ?? null },
        { $push: { scheduleHistory: { $each: [snapshot], $slice: -512 } } },
        { timestamps: false },
    );
}
