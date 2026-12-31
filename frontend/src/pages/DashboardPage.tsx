import SetupReminder from "../features/SetupReminder";
import Activity from "../features/Activity";
import { Ellipsis, Play, ChevronRight, Dumbbell, Check, Moon } from "lucide-react";
import { formatDate } from "../utils/date";
import { Muscles } from "../features/Body";
import Sheet from "../components/ui/Sheet";
import api from "../api/axios";
import { begin } from "../offline/workout";
import { journal, owner, cached, onlineOnly } from "../offline/store";
import { sync } from "../offline/sync";
import type { IWorkoutSession } from "../types/workoutSession.types";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { request, useRead, useAction } from "../api/client";
import { State } from "../components/ui/Kit";
import type { IDashboard } from "../types/dashboard.types";
import { confirmAction } from "../utils/confirm";
import { dayStatus, weekOf } from "../utils/week";
export default function DashboardPage({ onStarted }: { onStarted?: () => Promise<boolean> }) {
    const entry = !!onStarted;
    const q = useRead<IDashboard & { activeProgram?: { name: string } }>("/dashboard", true),
        a = useAction(),
        navigate = useNavigate();
    const todaySession = useRead<{ session?: { status: string; rescheduledTo?: string } }>("/calendar/today");
    const [expanded, setExpanded] = useState(false);
    const [otherOpen, setOtherOpen] = useState(false);
    const [options, showOptions] = useState(false);
    const schedule = useRead<{ date: string; day: { name: string } }>(
        entry ? null : "/workout-plans/schedule/next",
    );
    const programs = useRead<
        { _id: string; name: string; isDraft: boolean; days: { _id: string; name: string }[] }[]
    >(entry ? "/workout-plans/programs" : null);
    const [pendingDay, setPendingDay] = useState(false);
    const [local, setLocal] = useState<IWorkoutSession | null | undefined>();
    useEffect(() => {
        if (!q.data) return;
        const dashboard = q.data;
        void journal(
            owner,
            (j) => {
                if (
                    !j.queue.length &&
                    !q.response?.cachedAt &&
                    !j.drafts?.["gymtracker-active-draft"] &&
                    !j.drafts?.["gymtracker-extra-exercise"] &&
                    (!j.active ||
                        j.active._id !== dashboard.activeWorkout?._id ||
                        j.active.__v !== dashboard.activeWorkout?.__v)
                ) {
                    j.active = dashboard.activeWorkout ?? null;
                    j.drafts = {};
                }
                return {
                    active:
                        j.queue.length || (j.active && Object.keys(j.drafts ?? {}).length)
                            ? j.active
                            : undefined,
                    done: Object.values(j.pending).some(
                        (w) => w.status === "Completed" && w.scheduledDate === dashboard.today.date,
                    ),
                };
            },
            true,
        )
            .then((state) => {
                setLocal(state.active);
                setPendingDay(state.done);
            })
            .catch(() => {});
        if (q.response?.cachedAt) return;
        void navigator.storage?.persist?.().catch(() => {});
        for (const path of [
            "/exercises",
            ...(entry ? [] : ["/workout-plans/programs"]),
            "/workout-plans/schedule/current",
            ...(dashboard.today.canStartWorkout && dashboard.nextWorkoutPlan ? ["/workouts/preview"] : []),
        ])
            void cached(owner, path)
                .then((entry) => {
                    if (!entry || Date.now() - entry.at > 300000 || path === "/workouts/preview")
                        return api.get(path);
                })
                .catch(() => {});
    }, [q.data, q.response, entry]);
    useEffect(() => {
        window.addEventListener("workout-synced", q.reload);
        return () => window.removeEventListener("workout-synced", q.reload);
    }, [q.reload]);
    if (!q.data) return <State query={q} />;
    const {
        profile,
        today: serverToday,
        attendance,
        activeWorkout: serverActive,
        nextWorkoutPlan: next,
        recentWorkouts,
        activeProgram,
    } = q.data;
    const today = pendingDay
        ? { ...serverToday, status: "Completed", canStartWorkout: false, canSkipWorkout: false }
        : serverToday;
    const active = local === undefined ? serverActive : local;
    const days = weekOf(today.date),
        daily = q.data.analytics.workouts.daily,
        week = daily.filter((d) => days.includes(d.period)),
        count = week.filter((d) => d.completed > 0).length,
        target = profile?.trainingDaysPerWeek,
        loads = week.flatMap((d) => (d.volumeKgReps == null ? [] : [d.volumeKgReps])),
        volume = loads.length ? loads.reduce((sum, v) => sum + v, 0) : null;
    const statusFor = (date: string) =>
        dayStatus(
            q.data?.analytics.consistency.calendar.find((d) => d.date === date),
            attendance.calendar.find((d) => d.date === date)?.status ??
                (date === schedule.data?.date ? "Scheduled" : undefined),
        );
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const rest = !active && today.status === "Rest Day";
    function changeDay(date?: string) {
        showOptions(false);
        a.run(async () => {
            if (
                !(await confirmAction(
                    date ? "Move today’s workout to " + date + "?" : "Skip today’s workout?",
                ))
            )
                return;
            await request(
                "/workouts/skip",
                "POST",
                date ? { action: "reschedule", rescheduledTo: date } : {},
            );
            q.reload();
            todaySession.reload();
            schedule.reload();
        });
    }
    const scheduled = today.canStartWorkout && !!next;
    const exerciseRows =
        !active &&
        next &&
        expanded &&
        next.exercises.map((e, i) => {
            const ex = e.options?.find((o) => o.exerciseSlug === e.selectedExerciseSlug)?.exercise;
            return (
                <div key={i} className="row13">
                    {ex?.primaryMuscles ? <Muscles names={ex.primaryMuscles} size={52} /> : <Dumbbell />}
                    <div>
                        {ex ? <Link to={"/exercises/" + e.selectedExerciseSlug}>{ex.name}</Link> : e.name}
                        <small className="block">{ex?.equipment}</small>
                    </div>
                    <small>{e.sets} sets</small>
                </div>
            );
        });
    const previewList = !active && next && (
        <details
            className="panel upcoming today-list"
            onToggle={(event) => setExpanded(event.currentTarget.open)}
        >
            <summary>
                <span>
                    {today.canStartWorkout ? "Workout exercises" : "Upcoming workout"}
                    {!today.canStartWorkout && <small className="block">{next.name}</small>}
                </span>
                <ChevronRight size={18} aria-hidden />
            </summary>
            {exerciseRows}
        </details>
    );
    const start = (mode: string, programId?: string, workoutDayId?: string) =>
        a.run(async () => {
            if (!active) {
                if (programId || onlineOnly)
                    await request("/workouts/start", "POST", { mode, programId, workoutDayId });
                else {
                    const preview =
                        mode === "scheduled"
                            ? ((await cached<{ data: IWorkoutSession }>(owner, "/workouts/preview"))?.value
                                  .data ?? (await api.get("/workouts/preview")).data.data)
                            : undefined;
                    await begin(mode, preview);
                    sync();
                }
            }
            if (onStarted) await onStarted();
            else navigate("/workout");
        });
    return (
        <div className="stack">
            {q.response?.cachedAt && <small>Cached {new Date(q.response.cachedAt).toLocaleString()}</small>}
            <h1>
                {entry ? "Ready to train?" : greeting + ", " + (profile?.name?.split(" ")[0] || "athlete")}
            </h1>
            {!entry && (
                <Link to="/calendar" className="week13">
                    <span className="sr-only">Open training calendar </span>
                    {days.map((date) => {
                        const status = statusFor(date);
                        return (
                            <div
                                key={date}
                                aria-current={date === today.date ? "date" : undefined}
                                title={status}
                                data-status={status}
                            >
                                <span>
                                    {new Date(date + "T12:00").toLocaleDateString("en", { weekday: "short" })}
                                </span>
                                <b>{Number(date.slice(-2))}</b>
                                <span className="sr-only"> {status || "No entry"}. </span>
                                <span aria-hidden>
                                    {status === "Completed"
                                        ? "✓"
                                        : status?.includes("Skipped")
                                          ? "×"
                                          : status === "Partially Completed"
                                            ? "½"
                                            : status === "Rescheduled"
                                              ? "↗"
                                              : status === "Rest Day"
                                                ? "–"
                                                : status
                                                  ? "•"
                                                  : ""}
                                </span>
                            </div>
                        );
                    })}
                </Link>
            )}
            <div className={entry ? "stack" : "today-grid"}>
                <div className="stack">
                    <div className="photo13" data-rest={rest}>
                        <strong className="row13">
                            {rest ? <Moon size={16} /> : <Dumbbell size={16} />}
                            {active?.pausedAt
                                ? "Paused"
                                : todaySession.data?.session?.rescheduledTo
                                  ? "Moved to " + todaySession.data.session.rescheduledTo
                                  : active
                                    ? "In progress"
                                    : today.canStartWorkout
                                      ? "Today’s workout"
                                      : todaySession.data?.session?.status || today.status}{" "}
                            {activeProgram && " · " + activeProgram.name}
                        </strong>
                        <h2>
                            {active?.split ||
                                (today.canStartWorkout
                                    ? next?.name || "No active program"
                                    : today.status === "Rest Day"
                                      ? "Time to recover"
                                      : today.status === "Completed"
                                        ? "Workout complete"
                                        : today.status)}
                        </h2>
                        {rest && schedule.data && (
                            <span>
                                Next · {schedule.data.day.name} on {schedule.data.date}
                            </span>
                        )}
                        {(active || (today.canStartWorkout && next)) && (
                            <span>
                                {(active || next)?.exercises.length}{" "}
                                {(active || next)?.exercises.length === 1 ? "exercise" : "exercises"}
                            </span>
                        )}
                        <div className="row13 hero-actions">
                            {active || scheduled ? (
                                <button
                                    className={active ? "cta resume-fallback" : "cta"}
                                    disabled={a.busy}
                                    onClick={() => start("scheduled")}
                                >
                                    <Play size={15} fill="currentColor" />
                                    {active ? "Resume Workout" : "Start Workout"}
                                </button>
                            ) : entry ? (
                                <button className="cta" disabled={a.busy} onClick={() => start("freestyle")}>
                                    <Play size={16} fill="currentColor" />
                                    Start freestyle
                                </button>
                            ) : (
                                <Link className="cta" to="/plans">
                                    {activeProgram ? "View schedule" : "Choose a program"}
                                </Link>
                            )}
                            {today.canSkipWorkout && next && (
                                <button aria-label="Workout options" onClick={() => showOptions(true)}>
                                    <Ellipsis />
                                </button>
                            )}
                        </div>
                    </div>
                    <State query={a} />
                    {options && (
                        <Sheet title="Workout options" onClose={() => showOptions(false)}>
                            <div className="stack">
                                {activeProgram && (
                                    <form
                                        className="fields"
                                        onSubmit={(event) => {
                                            event.preventDefault();
                                            changeDay(String(new FormData(event.currentTarget).get("date")));
                                        }}
                                    >
                                        <label>
                                            Move to a training day within 30 days
                                            <input name="date" type="date" required min={today.date} />
                                        </label>
                                        <button className="cta">Reschedule</button>
                                    </form>
                                )}
                                <button className="text-danger" onClick={() => changeDay()}>
                                    Skip Workout
                                </button>
                                <button onClick={() => showOptions(false)}>Cancel</button>
                            </div>
                        </Sheet>
                    )}
                    {!entry && !active && <SetupReminder />}
                    {entry && !active && (
                        <>
                            {scheduled && (
                                <button
                                    className="quick-freestyle"
                                    disabled={a.busy}
                                    onClick={() => start("freestyle")}
                                >
                                    Start freestyle
                                </button>
                            )}
                            <details
                                className="today-list quick-options"
                                onToggle={(event) => setOtherOpen(event.currentTarget.open)}
                            >
                                <summary>
                                    Other workout options <ChevronRight size={18} aria-hidden />
                                </summary>
                                <div className="stack">
                                    <button disabled={a.busy} onClick={() => start("unscheduled")}>
                                        Start unscheduled
                                    </button>
                                    {!scheduled && (
                                        <Link className="tap" to="/plans">
                                            {activeProgram ? "View plan" : "Choose a program"}
                                        </Link>
                                    )}
                                    <State query={programs} />
                                    {otherOpen &&
                                        programs.data
                                            ?.filter((p) => !p.isDraft && p.days.length)
                                            .map((p) => (
                                                <fieldset key={p._id} className="stack">
                                                    <legend>{p.name}</legend>
                                                    {p.days.map((d) => (
                                                        <button
                                                            key={d._id}
                                                            disabled={a.busy}
                                                            onClick={() => start("unscheduled", p._id, d._id)}
                                                        >
                                                            {d.name}
                                                        </button>
                                                    ))}
                                                </fieldset>
                                            ))}
                                </div>
                            </details>
                        </>
                    )}
                    {!entry && (
                        <section className="panel week-summary">
                            <h2>This week</h2>
                            <div className="quick-stats">
                                <div>
                                    <Check size={18} aria-hidden />
                                    <b>
                                        {count}
                                        {target ? "/" + target : ""}
                                    </b>
                                    <small>Completed days</small>
                                </div>
                                <div>
                                    <Dumbbell size={18} aria-hidden />
                                    <b>{volume == null ? "—" : volume.toLocaleString()}</b>
                                    <small>
                                        {volume == null
                                            ? "No load recorded"
                                            : week.some((d) => d.missingVolumeSets)
                                              ? "Known kg × reps"
                                              : "kg × reps"}
                                    </small>
                                </div>
                            </div>
                        </section>
                    )}
                    {entry && previewList}
                </div>
                {!entry && (
                    <div className="stack">
                        <Activity />
                        {previewList}
                        <details className="panel today-list">
                            <summary>
                                Recent workouts <ChevronRight size={18} aria-hidden />
                            </summary>
                            {recentWorkouts.length === 0 && <p>No workouts recorded yet.</p>}
                            {recentWorkouts.slice(0, 3).map((w) => (
                                <Link className="between" key={w._id} to={"/history/" + w._id}>
                                    <span>
                                        {w.split}
                                        <small className="block">
                                            {w.startedAt && formatDate(w.startedAt)}
                                        </small>
                                    </span>
                                    <small>{w.status}</small>
                                </Link>
                            ))}
                            {recentWorkouts.length > 3 && (
                                <Link className="tap" to="/history">
                                    View all workouts
                                </Link>
                            )}
                        </details>
                    </div>
                )}
            </div>
        </div>
    );
}
