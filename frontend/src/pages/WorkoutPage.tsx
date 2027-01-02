import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clock3, ChevronDown, Ellipsis, Pause, Play, Check, Plus } from "lucide-react";
import Dashboard from "./DashboardPage";
import Recommendations from "../features/Recommendations";
import { Targets } from "../features/Completion";
import { formatTimer } from "../utils/format";
import { confirmAction } from "../utils/confirm";
import { notify } from "../utils/notify";
import { onlineOnly } from "../offline/store";
import { LoadingState } from "../components/ui/Feedback";
import Sheet from "../components/ui/Sheet";
import { useWorkoutSession } from "../hooks/useWorkoutSession";
import { useWorkoutDraft } from "../hooks/useWorkoutDraft";
import type { IWorkoutSession as Session } from "../types/workoutSession.types";
import WorkoutCardio from "../components/workout/WorkoutCardio";
import WorkoutExercises from "../components/workout/WorkoutExercises";
import RestTimer, { type RestControl } from "../components/workout/RestTimer";
import { duration, totals, nameOf, identity, scopeOf } from "../components/workout/logging";
import "../components/workout/active.css";

function Clock({ s }: { s: Session }) {
    const [now, tick] = useState(Date.now);
    useEffect(() => {
        if (s.pausedAt) return;
        const id = setInterval(() => tick(Date.now()), 1000);
        return () => clearInterval(id);
    }, [s.pausedAt]);
    return <strong>{formatTimer(duration(s, now))}</strong>;
}

function Receipt({ s }: { s: Session }) {
    const n = totals(s).count;
    const moves = s.exercises.filter((e) => e.sets.some((t) => t.completed)).length;
    const minutes = s.cardio.reduce((a, c) => a + c.durationMinutes, 0);
    return (
        <section className="aw aw-receipt">
            <Check size={44} />
            <h1>{s.status === "Completed" ? "Workout complete" : "Partial workout saved"}</h1>
            <p>
                {s.split} · {formatTimer(duration(s, Date.parse(s.updatedAt)))}
            </p>
            {n > 0 && (
                <strong>
                    {n} {n === 1 ? "set" : "sets"} across {moves} {moves === 1 ? "exercise" : "exercises"}
                </strong>
            )}
            {minutes > 0 && <strong>{minutes} min cardio</strong>}
            <p>{onlineOnly ? "Saved on server" : "Saved on this device"}</p>
            <Link className="aw-primary" to="/">
                Done
            </Link>
            <Link to={"/history/" + s._id}>Workout details & feedback</Link>
        </section>
    );
}
export default function WorkoutPage() {
    const workout = useWorkoutSession();
    const [receipt, show] = useState<Session>();
    const { session, loading, error } = workout;
    if (receipt) return <Receipt s={receipt} />;
    if (loading && !session) return <LoadingState>Loading workout…</LoadingState>;
    if (!session)
        return error ? (
            <div role="alert">
                {error}
                <button onClick={workout.refresh}>Retry</button>
            </div>
        ) : (
            <div className="stack quick-start">
                <Dashboard onStarted={workout.refresh} />
                <Recommendations />
            </div>
        );
    return <Active key={session._id} s={session} workout={workout} receipt={show} />;
}
function Active({
    s,
    workout,
    receipt,
}: {
    s: Session;
    workout: ReturnType<typeof useWorkoutSession>;
    receipt: (s: Session) => void;
}) {
    const { root, draft } = useWorkoutDraft(s._id, s.__v);
    const navigate = useNavigate();
    const rest = useRef<RestControl>(null);
    const [menu, open] = useState("");
    const [focus, select] = useState(() => {
        const i = s.exercises.findIndex(
            (e) => !e.skipped && e.sets.some((t) => !t.completed && t.status !== "skipped"),
        );
        return draft.fields.get("ui/focus") || (i >= 0 ? identity(s.exercises[i], i) : "");
    });
    const [pin, setPin] = useState(() => draft.fields.get("ui/pin") || "");
    const [auto, toggle] = useState(() => draft.fields.get("ui/auto") !== "off");
    const [vibrate, buzz] = useState(() => draft.fields.get("ui/buzz") === "yes");
    const { count, total, remaining, skipped } = totals(s);
    const disabled = workout.busy || workout.needsRefresh;
    const paused = !!s.pausedAt;
    const close = () => open("");
    const log = { session: s, workout, rest, draft, auto };
    function choose(id: string, scroll = true) {
        select(id);
        draft.set("ui/focus", id);
        close();
        if (scroll)
            requestAnimationFrame(() =>
                document.getElementById("move-" + id)?.scrollIntoView({ block: "start" }),
            );
    }
    useEffect(() => {
        const view = window.visualViewport;
        const node = root.current!;
        function resize() {
            if (!view || view.scale !== 1) return;
            node.style.setProperty("--view", view.height + "px");
            node.style.setProperty("--offset", view.offsetTop + "px");
            const field = document.activeElement;
            if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
                requestAnimationFrame(() =>
                    field.closest("form.aw-row")?.scrollIntoView({ block: "nearest" }),
                );
            }
        }
        resize();
        view?.addEventListener("resize", resize);
        view?.addEventListener("scroll", resize);
        return () => {
            view?.removeEventListener("resize", resize);
            view?.removeEventListener("scroll", resize);
        };
    }, [root]);
    async function finish(outcome: "partial" | "completed") {
        if (disabled) return;
        if (
            outcome === "completed" &&
            count < total &&
            !(await confirmAction("Count this workout as complete and advance rotation?"))
        )
            return;
        const result = await workout.finishWorkout({
            outcome,
            notes: (draft.fields.get("workout/notes") ?? s.notes ?? "").trim(),
        });
        if (result) {
            draft.discard();
            receipt(result);
        }
    }
    async function cancel() {
        if (
            (await confirmAction("Cancel this workout and discard your entries?")) &&
            (await workout.cancelWorkout())
        ) {
            draft.discard();
            notify("Workout cancelled");
            navigate("/");
        }
    }
    function clearCardio(key: string) {
        if (!key.startsWith("remove-")) return draft.clear(key);
        const i = Number(key.slice(7));
        draft.clear("cardio-" + i);
        for (const [k, v] of [...draft.fields].sort(([a], [b]) =>
            a.localeCompare(b, "en", { numeric: true }),
        )) {
            const n = Number(k.match(/^cardio-(\d+)\//)?.[1]);
            if (n > i) {
                draft.set(k);
                draft.set("cardio-" + (n - 1) + k.slice(k.indexOf("/")), v);
            }
        }
    }
    const edited = new Set(
        [...draft.fields.keys()]
            .filter((k) => /^(set-|cardio-|new-cardio|notes-|stash-)/.test(k))
            .map((k) => k.split("/")[0]),
    );
    const notes = (
        <label data-draft="workout">
            Workout notes
            <textarea aria-label="Workout notes" rows={3} name="notes" defaultValue={s.notes} />
        </label>
    );
    return (
        <div className="aw aw-live" ref={root}>
            <header className="aw-head">
                <div className="aw-line">
                    <Link aria-label="Minimize" to="/">
                        <ChevronDown />
                    </Link>
                    <h1>{s.split}</h1>
                    <button aria-label="Workout options" onClick={() => open("Workout options")}>
                        <Ellipsis />
                    </button>
                    <button
                        className="aw-outline"
                        disabled={disabled}
                        onClick={() => open("Finish workout?")}
                    >
                        Finish
                    </button>
                </div>
                <div className="aw-line">
                    <Clock3 size={16} />
                    <Clock s={s} />
                    <span>·</span>
                    <button onClick={() => open("Jump to exercise")}>
                        {count} / {total} sets <ChevronDown />
                    </button>
                    <button
                        disabled={disabled}
                        className="aw-end"
                        aria-label={paused ? "Resume workout" : "Pause workout"}
                        onClick={() => workout.change(paused ? "resume" : "pause")}
                    >
                        {paused ? <Play /> : <Pause />}
                        {paused ? "Resume" : "Pause"}
                    </button>
                </div>
                <progress aria-label="Workout completion" max={total || 1} value={count} />
            </header>
            {workout.error && <p role="alert">{workout.error}</p>}
            {workout.needsRefresh && (
                <button
                    onClick={async () => {
                        if (await confirmAction("Discard drafts and reload the latest workout?")) {
                            draft.discard();
                            location.reload();
                        }
                    }}
                >
                    Refresh workout
                </button>
            )}
            {paused && <p role="status">Workout paused</p>}
            <fieldset
                className="aw-scroll"
                disabled={disabled || paused}
                onFocus={(ev) => {
                    if (ev.target instanceof HTMLInputElement)
                        ev.target.closest(".aw-row")?.scrollIntoView({ block: "nearest" });
                }}
            >
                <WorkoutExercises
                    log={log}
                    focus={focus}
                    choose={choose}
                    pin={pin}
                    onPin={(id) => {
                        setPin(id);
                        draft.set("ui/pin", id);
                    }}
                />
                <button className="aw-wide" onClick={() => open("Cardio")}>
                    <Plus />
                    Cardio {s.cardio.length ? "· " + s.cardio.length : ""}
                </button>
            </fieldset>
            <RestTimer ref={rest} session={s} vibrate={vibrate} />
            {menu && (
                <Sheet key={menu} title={menu} onClose={close}>
                    <button className="sheet-close" onClick={close}>
                        Close
                    </button>
                    {workout.error && <p role="alert">{workout.error}</p>}
                    {menu === "Workout options" && (
                        <>
                            <p>
                                {s.planName || s.split} · {s.exercises.length} exercises
                            </p>
                            {notes}
                            <label>
                                <input
                                    type="checkbox"
                                    checked={auto}
                                    onChange={() => {
                                        draft.set("ui/auto", auto ? "off" : "on");
                                        toggle(!auto);
                                    }}
                                />{" "}
                                Automatic rest
                            </label>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={vibrate}
                                    onChange={() => {
                                        draft.set("ui/buzz", vibrate ? "no" : "yes");
                                        buzz(!vibrate);
                                    }}
                                />{" "}
                                Vibrate when rest ends
                            </label>
                            <Targets session={s} />
                            <button
                                disabled={disabled}
                                onClick={async () => {
                                    if (await confirmAction("Refresh workout and discard unsaved fields?")) {
                                        draft.discard();
                                        location.reload();
                                    }
                                }}
                            >
                                Refresh workout
                            </button>
                            <button className="aw-danger" disabled={disabled} onClick={cancel}>
                                Cancel workout
                            </button>
                        </>
                    )}
                    {menu === "Jump to exercise" &&
                        s.exercises.map((e, i) => (
                            <button key={identity(e, i)} onClick={() => choose(identity(e, i))}>
                                {i + 1}. {nameOf(e)}
                                <span className="aw-end">
                                    {e.sets.filter((t) => t.completed).length}/{e.sets.length}
                                </span>
                            </button>
                        ))}
                    {menu === "Cardio" && <WorkoutCardio session={s} workout={workout} clear={clearCardio} />}
                    {menu === "Finish workout?" && (
                        <>
                            <p>
                                <Clock s={s} /> · {count} {count === 1 ? "set" : "sets"} done · {remaining}{" "}
                                left · {skipped} skipped
                                {s.cardio.length ? " · " + s.cardio.length + " cardio" : ""}
                            </p>
                            {edited.size > 0 && (
                                <>
                                    <p>
                                        {edited.size} unsaved {edited.size === 1 ? "entry" : "entries"} will
                                        be excluded.
                                    </p>
                                    {s.exercises.map(
                                        (e, i) =>
                                            (edited.has("notes-" + identity(e, i)) ||
                                                e.sets.some((t) => edited.has(scopeOf(e, i, t)))) && (
                                                <button key={i} onClick={() => choose(identity(e, i))}>
                                                    Review {nameOf(e)}
                                                </button>
                                            ),
                                    )}
                                    {[...edited].some((k) => k.startsWith("stash-")) && (
                                        <p>Switch back to the original exercise to recover its drafts.</p>
                                    )}
                                    {[...edited].some((k) => k.includes("cardio")) && (
                                        <button onClick={() => open("Cardio")}>Review cardio</button>
                                    )}
                                </>
                            )}
                            {count || s.cardio.length ? (
                                <>
                                    {notes}
                                    {count < total && (
                                        <p>Saving a partial workout keeps your place in the rotation.</p>
                                    )}
                                    <button
                                        className={count < total ? "aw-primary" : ""}
                                        disabled={disabled}
                                        onClick={() => finish("partial")}
                                    >
                                        Finish partial
                                    </button>
                                    <button
                                        className={count === total ? "aw-primary" : ""}
                                        disabled={disabled}
                                        onClick={() => finish("completed")}
                                    >
                                        {count < total ? "Mark complete" : "Finish Workout"}
                                    </button>
                                </>
                            ) : (
                                <p>Complete a set or add cardio first.</p>
                            )}
                            <button onClick={close}>Keep training</button>
                        </>
                    )}
                </Sheet>
            )}
        </div>
    );
}
