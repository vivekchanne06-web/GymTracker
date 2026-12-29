import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { request, useRead, useAction } from "../api/client";
import { State } from "../components/ui/Kit";
import type { IDashboard } from "../types/dashboard.types";
import { confirmAction } from "../utils/confirm";
import { weekOf } from "../utils/week";
export default function DashboardPage({ entry = false }: { entry?: boolean }) {
    const q = useRead<IDashboard & { activeProgram?: { name: string } }>("/dashboard"),
        a = useAction(),
        navigate = useNavigate();
    const todaySession = useRead<{ session?: { status: string; rescheduledTo?: string } }>("/calendar/today");
    const [month, toggle] = useState(false);
    const programs = useRead<
        { _id: string; name: string; isDraft: boolean; days: { _id: string; name: string }[] }[]
    >(entry ? "/workout-plans/programs" : null);
    if (!q.data) return <State query={q} />;
    const {
        profile,
        today,
        attendance,
        activeWorkout: active,
        nextWorkoutPlan: next,
        recentWorkouts,
        activeProgram,
    } = q.data;
    const days = weekOf(today.date),
        monthStart = today.date.slice(0, 8) + "01",
        monthDays = Array.from(
            {
                length: new Date(
                    Date.UTC(Number(today.date.slice(0, 4)), Number(today.date.slice(5, 7)), 0),
                ).getUTCDate(),
            },
            (_, i) => monthStart.slice(0, 8) + String(i + 1).padStart(2, "0"),
        ),
        count = attendance.calendar.filter((d) => days.includes(d.date) && d.status === "Completed").length,
        target = profile?.trainingDaysPerWeek;
    const start = (mode: string, programId?: string, workoutDayId?: string) =>
        a.run(async () => {
            if (!active) await request("/workouts/start", "POST", { mode, programId, workoutDayId });
            if (entry) location.reload();
            else navigate("/workout");
        });
    return (
        <div className="stack">
            <h1>{entry ? "Workout" : "Hello, " + profile?.name?.split(" ")[0]}</h1>
            {!entry && (
                <section className="panel">
                    <div className="between">
                        <button aria-expanded={month} onClick={() => toggle(!month)}>
                            {new Date(today.date + "T12:00").toLocaleDateString("en", {
                                month: "long",
                                year: "numeric",
                            })}{" "}
                            {month ? "−" : "+"}
                        </button>
                        <Link className="tap" to="/calendar">
                            Calendar
                        </Link>
                    </div>
                    <div className="week13">
                        {(month ? monthDays : days).map((date) => {
                            const status = attendance.calendar.find((d) => d.date === date)?.status;
                            return (
                                <div
                                    key={date}
                                    style={
                                        month && date === monthStart
                                            ? { gridColumnStart: weekOf(date).indexOf(date) + 1 }
                                            : undefined
                                    }
                                    aria-current={date === today.date ? "date" : undefined}
                                    title={status}
                                >
                                    <span>
                                        {new Date(date + "T12:00").toLocaleDateString("en", {
                                            weekday: "short",
                                        })}
                                    </span>
                                    <b>{Number(date.slice(-2))}</b>
                                    <span aria-label={status}>
                                        {status === "Completed"
                                            ? "✓"
                                            : status === "Skipped"
                                              ? "×"
                                              : status === "Partially Completed"
                                                ? "½"
                                                : "·"}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}
            <div className="photo13">
                <strong>
                    {active?.pausedAt
                        ? "Paused"
                        : todaySession.data?.session?.rescheduledTo
                          ? "Moved to " + todaySession.data.session.rescheduledTo
                          : todaySession.data?.session?.status || today.status}{" "}
                    · {activeProgram?.name || "Today"}
                </strong>
                <h2>
                    {active?.split ||
                        (today.canStartWorkout ? next?.name || "No active program" : today.status)}
                </h2>
                {(active || (today.canStartWorkout && next)) && (
                    <span>
                        {(active || next)?.exercises.length}{" "}
                        {(active || next)?.exercises.length === 1 ? "exercise" : "exercises"}
                    </span>
                )}
            </div>
            <State query={a} />
            {active || (today.canStartWorkout && next) ? (
                <button className="cta" disabled={a.busy} onClick={() => start("scheduled")}>
                    {active ? "Resume Workout" : "Start Workout"}
                </button>
            ) : (
                <Link className="cta" to="/plans">
                    {activeProgram ? "View schedule" : "Choose a program"}
                </Link>
            )}
            {entry && !active && (
                <>
                    <button onClick={() => start("freestyle")}>Start freestyle</button>
                    <button onClick={() => start("unscheduled")}>Start unscheduled</button>
                    <State query={programs} />
                    {programs.data?.some((p) => !p.isDraft) && (
                        <details className="panel">
                            <summary>Train a different day</summary>
                            {programs.data
                                .filter((p) => !p.isDraft)
                                .map((p) => (
                                    <div key={p._id} className="stack">
                                        <b>{p.name}</b>
                                        {p.days.map((d) => (
                                            <button
                                                key={d._id}
                                                disabled={a.busy}
                                                onClick={() => start("unscheduled", p._id, d._id)}
                                            >
                                                {d.name}
                                            </button>
                                        ))}
                                    </div>
                                ))}
                        </details>
                    )}
                    <Link className="tap" to="/exercises">
                        Exercise Library
                    </Link>
                </>
            )}
            {!active && next && (
                <details className="panel">
                    <summary>Preview · {next.name}</summary>
                    {next.exercises.map((e, i) => (
                        <p key={i}>
                            {e.name} · {e.sets} sets
                        </p>
                    ))}
                </details>
            )}
            {today.canSkipWorkout && next && (
                <button
                    onClick={() =>
                        a.run(async () => {
                            if (await confirmAction("Skip today’s workout?")) {
                                await request("/workouts/skip", "POST", {});
                                q.reload();
                            }
                        })
                    }
                >
                    Skip Workout
                </button>
            )}
            {!entry && (
                <>
                    <div className="pair13 space-y-3">
                        <section className="panel">
                            <h2>This week</h2>
                            <div className="row13">
                                <svg width="96" height="96" viewBox="0 0 100 100" aria-hidden="true">
                                    <circle
                                        cx="50"
                                        cy="50"
                                        r="40"
                                        fill="none"
                                        stroke="var(--color-fill)"
                                        strokeWidth="10"
                                    />
                                    <circle
                                        cx="50"
                                        cy="50"
                                        r="40"
                                        fill="none"
                                        stroke="var(--blue)"
                                        strokeWidth="10"
                                        pathLength="100"
                                        strokeDasharray={
                                            Math.min(100, (count / (target || 7)) * 100) + " 100"
                                        }
                                        transform="rotate(-90 50 50)"
                                    />
                                </svg>
                                <strong>
                                    {count}
                                    {target ? " / " + target : ""} completed days
                                </strong>
                            </div>
                        </section>
                        <section className="panel">
                            <h2>Recent sessions</h2>
                            {!recentWorkouts.length && <p>Finish a workout to see it here.</p>}
                            {recentWorkouts.slice(0, 3).map((w) => (
                                <Link className="tap" key={w._id} to={"/history/" + w._id}>
                                    {w.split} · {w.status}
                                </Link>
                            ))}
                            <Link className="tap" to="/history">
                                Workout history
                            </Link>
                        </section>
                    </div>
                    <Link className="tap" to="/coach">
                        Explore Coach questions →
                    </Link>
                </>
            )}
        </div>
    );
}
