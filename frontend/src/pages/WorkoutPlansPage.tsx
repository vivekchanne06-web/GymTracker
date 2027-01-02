import { useState } from "react";
import { Ellipsis, Plus } from "lucide-react";
import Sheet from "../components/ui/Sheet";
import { Link } from "react-router-dom";
import { useAction, useRead, request } from "../api/client";
import { State } from "../components/ui/Kit";
import { confirmAction } from "../utils/confirm";
import { Picker } from "./ExercisesPage";
const base = "/workout-plans/programs";
type Slot = {
    name: string;
    sets: number;
    warmupSets?: number;
    options: {
        exerciseSlug: string;
        minReps?: number;
        maxReps?: number;
        minDuration?: number;
        maxDuration?: number;
    }[];
};
type Day = { _id: string; name: string; exercises: Slot[] };
type Program = {
    _id?: string;
    version?: number;
    name: string;
    description?: string;
    days: Day[];
    isDraft: boolean;
    schedule: { mode: string; paused: boolean; weekdays: { weekday: number; workoutDayId: string }[] };
};
type Template = { id: string; description: string; name: string; days: Day[] };
const week = "Sun Mon Tue Wed Thu Fri Sat".split(" ");
export function Days({ days }: { days: Day[] }) {
    return (
        <>
            {days.map((day, i) => (
                <details className="program-day" key={i}>
                    <summary>
                        {day.name} · {day.exercises.length}{" "}
                        {day.exercises.length === 1 ? "exercise" : "exercises"}
                    </summary>
                    {day.exercises.map((s, j) => (
                        <p className="py-2" key={j}>
                            {s.name} · {s.sets} sets{" "}
                            {s.options.map((o) => (
                                <span key={o.exerciseSlug} className="block muted">
                                    {o.exerciseSlug.replaceAll("-", " ")}{" "}
                                    {o.minReps && o.minReps + "–" + (o.maxReps || o.minReps) + " reps"}{" "}
                                    {o.minDuration &&
                                        o.minDuration + "–" + (o.maxDuration || o.minDuration) + "s"}
                                </span>
                            ))}
                        </p>
                    ))}
                </details>
            ))}
        </>
    );
}
function Builder({ initial, close }: { initial: Program; close: (saved: boolean) => void }) {
    const [p, set] = useState(initial),
        [step, go] = useState(0),
        [picker, pick] = useState<number>(),
        a = useAction();
    function edit(fn: (draft: Program) => void) {
        const copy = structuredClone(p);
        fn(copy);
        set(copy);
    }
    return (
        <div className="fields panel">
            <progress aria-label="Program builder" max="3" value={step + 1} className="w-full" />
            <h2>{["Name your program", "Build workout days", "Set your schedule"][step]}</h2>
            {step === 0 && (
                <label>
                    Program name
                    <input value={p.name} onChange={(e) => set({ ...p, name: e.target.value })} />
                </label>
            )}
            {step === 1 && (
                <>
                    {p.days.map((d, i) => (
                        <section className="stack" key={d._id}>
                            <label>
                                Day {i + 1}
                                <input
                                    value={d.name}
                                    onChange={(e) => edit((x) => (x.days[i].name = e.target.value))}
                                />
                            </label>
                            {d.exercises.map((s, j) => (
                                <div className="row13" key={j}>
                                    <b>{s.name}</b>
                                    <label>
                                        Sets
                                        <input
                                            type="number"
                                            min={1}
                                            max={30}
                                            value={s.sets}
                                            onChange={(e) =>
                                                edit(
                                                    (x) =>
                                                        (x.days[i].exercises[j].sets = Number(
                                                            e.target.value,
                                                        )),
                                                )
                                            }
                                        />
                                    </label>
                                    {s.options.map((o, k) => (
                                        <details key={k}>
                                            <summary>Targets · {o.exerciseSlug}</summary>
                                            {(["minReps", "maxReps", "minDuration", "maxDuration"] as const)
                                                .filter((field) => o[field] != null)
                                                .map((field) => (
                                                    <label key={field}>
                                                        {field
                                                            .replace("Duration", " seconds")
                                                            .replace("Reps", " reps")}
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            value={o[field]}
                                                            onChange={(e) =>
                                                                edit(
                                                                    (x) =>
                                                                        (x.days[i].exercises[j].options[k][
                                                                            field
                                                                        ] = Number(e.target.value)),
                                                                )
                                                            }
                                                        />
                                                    </label>
                                                ))}
                                        </details>
                                    ))}
                                    <button
                                        disabled={!j}
                                        onClick={() =>
                                            edit((x) => {
                                                const list = x.days[i].exercises;
                                                list.splice(j - 1, 0, ...list.splice(j, 1));
                                            })
                                        }
                                    >
                                        Move up
                                    </button>
                                    <button onClick={() => edit((x) => x.days[i].exercises.splice(j, 1))}>
                                        Remove
                                    </button>
                                </div>
                            ))}
                            <button onClick={() => pick(i)}>Add exercise</button>
                            <button
                                onClick={() =>
                                    edit((x) => {
                                        x.days.splice(i, 1);
                                        x.schedule.weekdays = x.schedule.weekdays.filter(
                                            (w) => w.workoutDayId !== d._id,
                                        );
                                    })
                                }
                            >
                                Remove day
                            </button>
                        </section>
                    ))}
                    <button
                        onClick={() =>
                            edit((x) =>
                                x.days.push({
                                    _id: Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
                                        v.toString(16).padStart(2, "0"),
                                    ).join(""),
                                    name: "Day " + (p.days.length + 1),
                                    exercises: [],
                                }),
                            )
                        }
                    >
                        Add workout day
                    </button>
                    {picker !== undefined && (
                        <Picker
                            close={() => pick(undefined)}
                            select={(e) => {
                                edit((x) =>
                                    x.days[picker].exercises.push({
                                        name: e.name,
                                        sets: 3,
                                        options: [
                                            {
                                                exerciseSlug: e.slug,
                                                ...(e.trackingType.includes("Reps")
                                                    ? { minReps: 8, maxReps: 12 }
                                                    : { minDuration: 30, maxDuration: 60 }),
                                            },
                                        ],
                                    }),
                                );
                                pick(undefined);
                            }}
                        />
                    )}
                </>
            )}
            {step === 2 && (
                <>
                    <label>
                        Mode
                        <select
                            value={p.schedule.mode}
                            onChange={(e) =>
                                edit((x) => {
                                    x.schedule.mode = e.target.value;
                                    x.schedule.weekdays = [];
                                })
                            }
                        >
                            {["rotation", "fixed-weekly", "flexible-weekly"].map((m) => (
                                <option key={m}>{m}</option>
                            ))}
                        </select>
                    </label>
                    {p.schedule.mode === "fixed-weekly" &&
                        week.map((label, weekday) => (
                            <label key={label}>
                                {label}
                                <select
                                    value={
                                        p.schedule.weekdays.find((w) => w.weekday === weekday)
                                            ?.workoutDayId || ""
                                    }
                                    onChange={(e) =>
                                        edit((x) => {
                                            x.schedule.weekdays = x.schedule.weekdays.filter(
                                                (w) => w.weekday !== weekday,
                                            );
                                            if (e.target.value)
                                                x.schedule.weekdays.push({
                                                    weekday,
                                                    workoutDayId: e.target.value,
                                                });
                                        })
                                    }
                                >
                                    <option value="">Rest</option>
                                    {p.days.map((d) => (
                                        <option value={d._id} key={d._id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ))}
                    <Days days={p.days} />
                </>
            )}
            <State query={a} />
            <div className="row13">
                <button onClick={() => (step ? go(step - 1) : close(false))}>
                    {step ? "Back" : "Cancel"}
                </button>
                <button
                    className="cta"
                    disabled={a.busy || !p.name.trim()}
                    onClick={() =>
                        step < 2
                            ? go(step + 1)
                            : a.run(async () => {
                                  const { version, name, description, days, schedule } = p;
                                  await request(base + (p._id ? "/" + p._id : ""), p._id ? "PUT" : "POST", {
                                      name,
                                      description,
                                      version,
                                      days,
                                      schedule,
                                      isDraft: false,
                                  });
                                  close(true);
                              })
                    }
                >
                    {step === 2 ? "Save program" : "Next"}
                </button>
            </div>
        </div>
    );
}
export default function Plans() {
    const q = useRead<Program[]>(base),
        current = useRead<{
            programId: string;
            status: string;
            date: string;
            restDays: number[];
            rescheduledWorkout?: { date: string };
        }>("/workout-plans/schedule/current");
    const [tab, show] = useState("My Plan"),
        [menu, setMenu] = useState<Program | "create">(),
        [draft, edit] = useState<Program>(),
        a = useAction();
    const t = useRead<Template[]>(tab === "Templates" ? "/workout-templates" : null),
        next = useRead<{ date: string; day: Day }>(
            tab === "Schedule" ? "/workout-plans/schedule/next" : null,
        );
    function refresh() {
        q.reload();
        current.reload();
        next.reload();
        show("My Plan");
    }
    function act(url: string, method = "POST", body: unknown = {}, confirm?: string) {
        return a.run(async () => {
            if (confirm && !(await confirmAction(confirm))) return;
            await request(url, method, body);
            refresh();
        });
    }
    const active = q.data?.find((p) => p._id === current.data?.programId);
    const others = q.data?.filter((p) => p !== active) ?? [];
    function programCard(p: Program) {
        const selected = p === active;
        return (
            <section key={p._id} className="panel plan-card" data-active={selected}>
                <div className="plan-heading">
                    <div>
                        <strong>{selected ? "Active plan" : p.isDraft ? "Draft" : "Inactive"}
                            {p.schedule.paused && " · Paused"}
                        </strong>
                        <h2>{p.name}</h2>
                        <small>
                            {p.days.length} {p.days.length === 1 ? "day" : "days"} ·{" "}
                            {p.schedule.mode === "rotation" ? "Rotation" :
                                p.schedule.mode === "fixed-weekly" ? "Fixed weekly" : "Flexible weekly"}
                        </small>
                    </div>
                    <button aria-label={"Plan options for " + p.name} aria-haspopup="dialog"
                        disabled={a.busy || current.loading} onClick={() => setMenu(p)}>
                        <Ellipsis aria-hidden />
                    </button>
                </div>
                <Days days={p.days} />
                <div className="plan-actions">
                    <button disabled={a.busy} onClick={() => edit(p)}>Edit plan</button>
                    {!selected && !p.isDraft && !current.error && (
                        <button disabled={a.busy || current.loading}
                            onClick={() => act(base + "/" + p._id + "/activate", "POST", {},
                                active ? "Activate this program in place of the current selection?" : "Activate this program?")}>
                            Activate
                        </button>
                    )}
                </div>
            </section>
        );
    }
    function programOptions(p: Program) {
        const url = base + "/" + p._id;
        function run(path: string, method = "POST", body: unknown = {}, confirm?: string) {
            setMenu(undefined);
            void act(url + path, method, body, confirm);
        }
        return (
            <Sheet title={p.name} onClose={() => setMenu(undefined)}>
                <div className="stack">
                    <button onClick={() => run("/duplicate")}>Duplicate</button>
                    <button onClick={() => run("/schedule", "PATCH", {
                        paused: !p.schedule.paused, version: p.version,
                    })}>{p.schedule.paused ? "Resume" : "Pause"}</button>
                    {p === active && (
                        <button onClick={() => run("/deactivate", "POST", {}, "Deactivate this program?")}>
                            Deactivate
                        </button>
                    )}
                    <button className="text-danger"
                        onClick={() => run("", "DELETE", {}, "Archive this program?")}>
                        Archive
                    </button>
                    <button onClick={() => setMenu(undefined)}>Cancel</button>
                </div>
            </Sheet>
        );
    }
    if (draft)
        return (
            <Builder
                initial={draft}
                close={(saved) => {
                    edit(undefined);
                    if (saved) refresh();
                }}
            />
        );
    return (
        <div className="stack programs">
            <div className="between">
                <h1>Plan</h1>
                <Link className="tap" to="/exercises">
                    Exercise Library
                </Link>
            </div>
            <div className="row13 plan-tabs" role="group" aria-label="Plan views">
                {["My Plan", "Templates", "Schedule"].map((x) => (
                    <button key={x} aria-pressed={tab === x} onClick={() => show(x)}>
                        {x}
                    </button>
                ))}
            </div>
            <State query={a} />
            <State query={current} />
            {tab === "Templates" ? (
                <>
                    <State query={t} />
                    {t.data?.map((x) => (
                        <section key={x.id} className="panel">
                            <h2>{x.name}</h2>
                            <p>
                                {x.description} · {x.days.length} days
                            </p>
                            <Days days={x.days} />
                            <button onClick={() => act("/workout-templates/" + x.id + "/copy")}>
                                Copy to my programs
                            </button>
                        </section>
                    ))}
                </>
            ) : tab === "Schedule" ? (
                <section className="panel fields">
                    <h2>
                        {current.data?.date} · {current.data?.status}
                    </h2>
                    <Link to="/profile" className="tap">
                        Edit rest days in Profile →
                    </Link>
                    <p>Fixed rest days · {current.data?.restDays.map((i) => week[i]).join(", ") || "None"}</p>
                    <State query={next} />
                    <p>Next projection · {next.data ? next.data.date + " " + next.data.day.name : "None"}</p>
                    {current.data?.rescheduledWorkout && (
                        <p>Rescheduled to {current.data.rescheduledWorkout.date}</p>
                    )}
                    <details>
                        <summary>Workout options</summary>
                        <form
                            className="fields"
                            onSubmit={(e) => {
                                e.preventDefault();
                                act(
                                    "/workouts/skip",
                                    "POST",
                                    {
                                        action: "reschedule",
                                        rescheduledTo: new FormData(e.currentTarget).get("date"),
                                    },
                                    "Move today’s workout?",
                                );
                            }}
                        >
                            <label>
                                New date within 30 days
                                <input name="date" type="date" required />
                            </label>
                            <button>Reschedule today</button>
                        </form>
                        <button onClick={() => act("/workouts/skip", "POST", {}, "Skip today’s workout?")}>
                            Skip today
                        </button>
                    </details>
                </section>
            ) : (
                <>
                    <State query={q} />
                    {q.data?.length === 0 && (
                        <div className="photo13">
                            <strong>Start training</strong>
                            <h2>Choose your split</h2>
                            <button className="cta" onClick={() => show("Templates")}>
                                Browse templates
                            </button>
                        </div>
                    )}
                    {active && programCard(active)}
                    {active && others.length > 0 ? (
                        <details className="panel other-plans">
                            <summary>Other programs ({others.length})</summary>
                            {others.map(programCard)}
                        </details>
                    ) : others.map(programCard)}
                    <button className="cta" aria-haspopup="dialog" onClick={() => setMenu("create")}>
                        <Plus size={18} aria-hidden /> Create plan
                    </button>
                    {menu === "create" ? (
                        <Sheet title="Create plan" onClose={() => setMenu(undefined)}>
                            <div className="stack">
                                <button onClick={() => {
                                    setMenu(undefined);
                                    edit({
                                        name: "", days: [], isDraft: true,
                                        schedule: { mode: "rotation", weekdays: [], paused: false },
                                    });
                                }}>Build manually</button>
                                <Link className="tap" to="/coach?program=1">Create with AI</Link>
                                <button onClick={() => setMenu(undefined)}>Cancel</button>
                            </div>
                        </Sheet>
                    ) : menu && programOptions(menu)}
                </>
            )}
        </div>
    );
}
