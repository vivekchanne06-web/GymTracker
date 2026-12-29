import { useState } from "react";
import { Link } from "react-router-dom";
import TrendChart from "../components/common/TrendChart";
import { useRead } from "../api/client";
import { Facts, State } from "../components/ui/Kit";
import Body from "./Body";
type Daily = { period: string; workingSets: number; volumeKgReps: number | null; unpausedSeconds: number };
type Report = {
    result: {
        trainingDays: number;
        completed: number;
        partial: number;
        workingSets: number;
        daily: Daily[];
        groups: { name: string; primary: number; secondary: number }[];
        byExercise: { slug: string; workingSets: number }[];
        adherencePercent: number | null;
        scheduled: number;
        unknownDays: number;
        modalities: { modality: string; seconds: number | null; distanceKm: number | null }[];
        exercises: {
            slug: string;
            mode: string;
            equipment: string;
            basis: string;
            side?: string;
            records: Record<string, { value: number }>;
        }[];
    };
};
const sections = {
    Overview: "workouts",
    Strength: "personal-records",
    "Muscle analysis": "muscle-groups",
    Cardio: "cardio",
    Consistency: "consistency",
    Goals: "goals",
};
export default function Analytics() {
    const [range, apply] = useState("last-30"),
        [path, choose] = useState("workouts");
    const [dates, update] = useState("");
    const query = range === "custom" ? dates : range === "all" ? "" : "range=" + range;
    const q = useRead<Report>(range === "custom" && !dates ? null : "/analytics/" + path + "?" + query),
        r = q.data?.result;
    return (
        <div className="stack">
            <div className="between">
                <Link to="/history" className="tap">
                    Workout History
                </Link>
                <label>
                    Range{" "}
                    <select
                        className="rounded-xl p-3 bg-surface"
                        value={range}
                        onChange={(e) => apply(e.target.value)}
                    >
                        {[7, 30, 90, 180, 365].map((n) => (
                            <option key={n} value={"last-" + n}>
                                Last {n} days
                            </option>
                        ))}
                        {path === "personal-records" && <option value="all">Lifetime</option>}
                        <option value="custom">Custom</option>
                    </select>
                </label>
            </div>
            {range === "custom" && (
                <form
                    className="fields panel"
                    onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        update("from=" + f.get("from") + "&to=" + f.get("to"));
                    }}
                >
                    <label>
                        From
                        <input name="from" type="date" required />
                    </label>
                    <label>
                        To
                        <input name="to" type="date" required />
                    </label>
                    <button>Apply up to 366 days</button>
                </form>
            )}
            <div className="metrics row13">
                {Object.entries(sections).map(([name, value]) => (
                    <button
                        key={value}
                        onClick={() => {
                            if (range === "all") apply("last-30");
                            choose(value);
                        }}
                        aria-pressed={path === value}
                    >
                        {name}
                    </button>
                ))}
            </div>
            <State query={q} />
            {r &&
                (path === "workouts" ? (
                    <>
                        <section className="panel">
                            <div className="totals grid grid-cols-2 gap-4 sm:grid-cols-4">
                                {[
                                    ["Training days", r.trainingDays],
                                    ["Working sets", r.workingSets],
                                    ["Full", r.completed],
                                    ["Partial", r.partial],
                                ].map(([k, v]) => (
                                    <div key={k}>
                                        <small>{k}</small>
                                        <div className="text-3xl font-bold">{v}</div>
                                    </div>
                                ))}
                            </div>
                        </section>
                        {r.daily.length ? (
                            <>
                                <TrendChart
                                    title="Daily training"
                                    records={r.daily.map((d) => ({ ...d, date: d.period }))}
                                    series={[
                                        { key: "workingSets", label: "Working sets", unit: "sets" },
                                        { key: "volumeKgReps", label: "Volume", unit: "kg × reps" },
                                        { key: "unpausedSeconds", label: "Active time", unit: "s" },
                                    ]}
                                />
                                <details className="panel">
                                    <summary>Daily values</summary>
                                    <Facts
                                        value={r.daily.map(
                                            ({ period, workingSets, volumeKgReps, unpausedSeconds }) => ({
                                                period,
                                                workingSets,
                                                volumeKgReps,
                                                unpausedSeconds,
                                            }),
                                        )}
                                    />
                                </details>
                            </>
                        ) : (
                            <p>No sessions recorded in this range.</p>
                        )}
                        {r.byExercise.map((e) => (
                            <Link className="tap" key={e.slug} to={"/exercises/" + e.slug}>
                                {e.slug.replaceAll("-", " ")} · {e.workingSets} working sets
                            </Link>
                        ))}
                    </>
                ) : path === "muscle-groups" ? (
                    <section className="panel">
                        <h2>Muscle analysis</h2>
                        <Body groups={r.groups} />
                        <p>
                            Blue marks primary working sets. More saturated blue indicates more exposure.
                            Unmarked areas have no mapped primary work. Exposure doesn't measure growth or
                            recovery.
                        </p>
                        {!r.groups.length && <p>No attributed working sets yet.</p>}
                        {r.groups.map((g) => (
                            <div key={g.name}>
                                <b>{g.name}</b> · {g.primary} primary · {g.secondary} secondary
                                <progress
                                    className="w-full"
                                    aria-label={g.name + " primary sets"}
                                    value={g.primary}
                                    max={Math.max(1, ...r.groups.map((x) => x.primary))}
                                />
                            </div>
                        ))}
                    </section>
                ) : (
                    <section className="panel">
                        <h2>
                            {Object.keys(sections).find((k) => sections[k as keyof typeof sections] === path)}
                        </h2>
                        {path === "personal-records" ? (
                            r.exercises.length ? (
                                r.exercises.map((x, i) => (
                                    <details key={i}>
                                        <summary>
                                            {x.slug.replaceAll("-", " ")} · {x.equipment} · {x.basis} {x.side}
                                        </summary>
                                        <Facts
                                            value={Object.fromEntries(
                                                Object.entries(x.records).map(([k, v]) => [k, v.value]),
                                            )}
                                        />
                                        <Link className="tap" to={"/exercises/" + x.slug}>
                                            Exercise history
                                        </Link>
                                    </details>
                                ))
                            ) : (
                                <p>No comparable records in this period.</p>
                            )
                        ) : path === "consistency" ? (
                            <>
                                <div className="totals grid grid-cols-2 gap-3">
                                    <div>
                                        <small>Training days</small>
                                        <h2>{r.trainingDays}</h2>
                                    </div>
                                    <div>
                                        <small>Adherence</small>
                                        <h2>{r.adherencePercent == null ? "—" : r.adherencePercent + "%"}</h2>
                                    </div>
                                </div>
                                {r.adherencePercent == null && (
                                    <p>There isn’t enough fixed schedule data to calculate adherence.</p>
                                )}
                                <details>
                                    <summary>Attendance details</summary>
                                    <Facts value={r} />
                                </details>
                            </>
                        ) : path === "cardio" ? (
                            <>
                                {!r.modalities.length && <p>No cardio recorded.</p>}
                                {r.modalities.map((m) => (
                                    <details key={m.modality}>
                                        <summary>
                                            {m.modality} ·{" "}
                                            {m.seconds == null
                                                ? "Time unavailable"
                                                : Math.round(m.seconds / 6) / 10 + " min"}
                                            {m.distanceKm != null && " · " + m.distanceKm + " km"}
                                        </summary>
                                        <Facts value={m} />
                                    </details>
                                ))}
                                {!!r.modalities.length && (
                                    <details>
                                        <summary>All cardio data</summary>
                                        <Facts value={r} />
                                    </details>
                                )}
                            </>
                        ) : (
                            <Facts value={r} />
                        )}
                    </section>
                ))}
        </div>
    );
}
