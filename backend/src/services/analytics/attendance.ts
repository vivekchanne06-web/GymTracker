import Profile from "../../models/profile.model.ts";
import { WorkoutStatus as Status, WorkoutSkipAction as Action } from "../../types/workoutSession.types.ts";
import { addLocalDays, getLocalWeekday, getWeekBounds } from "../../utils/workoutDate.ts";
import { round } from "../../utils/analytics.ts";
import { daysBetween, type Context, type Session } from "./query.ts";

function emptyDay() {
    return {
        completed: 0,
        partial: 0,
        freestyle: 0,
        unscheduled: 0,
        cancelled: 0,
        scheduledCompleted: 0,
        scheduledPartial: 0,
        skipped: 0,
        rest: 0,
        rescheduled: 0,
        rescheduledTo: undefined as string | undefined,
    };
}

export class Attendance {
    private days = new Map<string, ReturnType<typeof emptyDay>>();
    // Reschedules may originate up to 30 local dates before the visible interval.
    private deferredUntil = new Map<string, { from: string; to: string }[]>();
    add(s: Session, date: string) {
        const d = this.days.get(date) ?? emptyDay();
        this.days.set(date, d);
        const scheduled = s.startMode === "scheduled" || (!s.startMode && !!s.workoutPlanId);
        if (s.status === Status.CANCELLED) {
            d.cancelled++;
            return;
        }
        if (s.status === Status.SKIPPED) {
            if (s.skipAction === Action.REST) d.rest++;
            else if (s.skipAction === Action.RESCHEDULE) {
                d.rescheduled++;
                d.rescheduledTo = s.rescheduledTo;
                if (s.rescheduledTo && s.workoutPlanId) {
                    const id = String(s.workoutPlanId);
                    const windows = this.deferredUntil.get(id) ?? [];
                    windows.push({ from: date, to: s.rescheduledTo });
                    this.deferredUntil.set(id, windows);
                }
            } else d.skipped++;
            return;
        }
        if (s.startMode === "freestyle") d.freestyle++;
        if (s.startMode === "unscheduled") d.unscheduled++;
        if (s.status === Status.COMPLETED) {
            d.completed++;
            if (scheduled) d.scheduledCompleted++;
        } else {
            d.partial++;
            if (scheduled) d.scheduledPartial++;
        }
    }

    async result(c: Context) {
        const profile = await Profile.findOne({ userId: c.userId }).select("scheduleHistory").lean();
        const changes = (profile?.scheduleHistory ?? [])
            .filter((e) => !c.cutoff || e.recordedAt <= c.cutoff)
            .reverse();
        const calendar = [];
        const weeks = new Map<string, { trained: number; completedDays: number; target: number | null }>();
        const interruptions = [];
        let previous: string | undefined;

        let scheduled = 0,
            completedScheduled = 0,
            partialScheduled = 0,
            unknownDays = 0,
            trainingDays = 0;
        for (let date = c.dates.from!; date <= c.dates.to! && date <= c.today; date = addLocalDays(date, 1)) {
            const d = this.days.get(date) ?? emptyDay();
            const epoch = changes.find((e) => e.effectiveDate <= date);
            const deferred = this.deferredUntil
                .get(String(epoch?.programId))
                ?.find((w) => w.from < date && w.to >= date)?.to;
            const relevant = epoch && (!c.programId || String(epoch.programId) === c.programId) && !c.slug;
            const trained = d.completed + d.partial > 0;
            const start = getWeekBounds(date).start;
            const week = weeks.get(start) ?? { trained: 0, completedDays: 0, target: null };
            if (relevant) week.target = epoch.target;
            if (trained) {
                week.trained++;
                trainingDays++;
                if (previous && daysBetween(previous, date) > 1)
                    interruptions.push({
                        after: previous,
                        before: date,
                        daysWithoutRecordedTraining: daysBetween(previous, date) - 1,
                    });
                previous = date;
            }
            if (d.completed) week.completedDays++;
            weeks.set(start, week);
            let occurrence = "unknown";
            if (d.scheduledCompleted) occurrence = "completed";
            else if (d.scheduledPartial) occurrence = "partial";
            else if (d.rest) occurrence = "rest";
            else if (d.rescheduled) {
                occurrence = "rescheduled";
            } else if (d.skipped) occurrence = "skipped";
            else if (relevant) {
                const weekday = getLocalWeekday(date);
                if (epoch.paused) occurrence = "paused";
                else if (epoch.restDays.includes(weekday)) occurrence = "rest";
                else if (!epoch.mode) occurrence = "freestyle";
                else if (deferred === date) occurrence = "due";
                else if (epoch.mode === "fixed-weekly")
                    occurrence = epoch.weekdays.includes(weekday) ? "due" : "rest";
                else if (deferred && date < deferred) occurrence = "deferred";
                else if (epoch.mode === "flexible-weekly") occurrence = "flexible";
                else occurrence = "due";
            }
            if (occurrence === "due" && date < c.today) occurrence = "missed";
            if (occurrence === "unknown") unknownDays++;
            if (["completed", "partial", "skipped", "missed"].includes(occurrence)) scheduled++;
            completedScheduled += d.scheduledCompleted;
            partialScheduled += d.scheduledPartial;
            calendar.push({
                date,
                ...d,
                trained,
                occurrence,
                source:
                    d.scheduledCompleted || d.scheduledPartial || d.skipped || d.rest || d.rescheduled
                        ? "recorded"
                        : relevant
                          ? "schedule-history"
                          : "unavailable",
            });
        }
        return {
            trainingDays,
            scheduled,
            completedScheduled,
            partialScheduled,
            unknownDays,
            calendar,
            interruptions,
            lastTrainingDate: previous ?? null,
            daysSinceTraining: previous ? daysBetween(previous, c.today) : null,
            weekly: Array.from(weeks, ([start, w]) => ({ start, ...w })),
            adherencePercent:
                scheduled && !unknownDays && !c.slug && !calendar.some((d) => d.occurrence === "flexible")
                    ? round((completedScheduled * 100) / scheduled)
                    : null,
            knownOccurrencePercent: scheduled ? round((completedScheduled * 100) / scheduled) : null,
        };
    }
}
