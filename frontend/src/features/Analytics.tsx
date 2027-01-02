import { useState, type ReactNode } from "react";
import { ChevronRight, Ellipsis } from "lucide-react";
import Sheet from "../components/ui/Sheet";
import { Link } from "react-router-dom";
import TrendChart from "../components/common/TrendChart";
import { useRead } from "../api/client";
import { Facts, State } from "../components/ui/Kit";
import Body from "./Body";
type Daily = { period: string; workingSets: number; volumeKgReps: number | null; unpausedSeconds: number };
type Report = {
    range?: { from: string; to: string };
    result: {
        trainingDays: number;
        volumeKgReps?: number | null;
        missingVolumeSets?: number;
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
    Strength: "personal-records",
    "Muscle analysis": "muscle-groups",
    Cardio: "cardio",
    Consistency: "consistency",
    "Body composition": "body",
    Goals: "goals",
};
function Breakdown({
    title,
    children,
    className,
}: {
    title: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    return (
        <details className={className} onToggle={(e) => setOpen(e.currentTarget.open)}>
            <summary>{title}</summary>
            {open && children}
        </details>
    );
}
export default function Analytics({ body }: { body: (range?: Report["range"]) => ReactNode }) {
    const [menu, setMenu] = useState(false);
    const [lifetime, setLifetime] = useState(false);
    const [range, apply] = useState("last-30"),
        [path, choose] = useState("");
    const [dates, update] = useState("");
    const query = range === "custom" ? dates : "range=" + range;
    const q = useRead<Report>(query ? "/analytics/workouts?" + query : null, true);
    const r = q.data?.result;
    const detail = useRead<Report>(
        path && path !== "body" && query
            ? "/analytics/" + path + (path === "personal-records" && lifetime ? "" : "?" + query)
            : null,
        true,
    );
    return (
        <div className="stack analytics-layout">
            <header className="between">
                <h1>Progress</h1>
                <label>
                    <span className="sr-only">Date range</span>
                    <select
                        className="rounded-xl p-3 bg-surface"
                        value={range}
                        onChange={(e) => {
                            apply(e.target.value);
                            update("");
                            setLifetime(false);
                        }}
                    >
                        {[7, 30, 90, 180, 365].map((n) => (
                            <option key={n} value={"last-" + n}>
                                Last {n} days
                            </option>
                        ))}
                        <option value="custom">Custom</option>
                    </select>
                </label>
                <button aria-label="Progress options" aria-haspopup="dialog" onClick={() => setMenu(true)}>
                    <Ellipsis />
                </button>
            </header>
            <div className="progress-links">
                <Link to="/history">Workout History</Link>
                <Link to="/measurements">Measurements</Link>
            </div>
            {menu && (
                <Sheet title="Progress options" onClose={() => setMenu(false)}>
                    <div className="stack">
                        <button
                            disabled={q.loading || detail.loading || !query}
                            onClick={() => {
                                setMenu(false);
                                q.reload();
                                if (path && path !== "body") detail.reload();
                            }}
                        >
                            Refresh training data
                        </button>
                        <button onClick={() => setMenu(false)}>Cancel</button>
                    </div>
                </Sheet>
            )}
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
            {!r && <State query={q} />}
            {r && (
                <>
                    <section className="panel">
                        <div className="totals grid grid-cols-2 gap-4 sm:grid-cols-4">
                            {[
                                ["Training days", r.trainingDays],
                                [
                                    r.missingVolumeSets ? "Known volume (kg × reps)" : "Volume (kg × reps)",
                                    r.volumeKgReps?.toLocaleString() ?? "—",
                                ],
                                ["Working sets", r.workingSets],
                                ["Full / partial", r.completed + " / " + r.partial],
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
                            <Breakdown className="panel" title="Daily values">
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
                            </Breakdown>
                        </>
                    ) : (
                        <p>No sessions recorded in this range.</p>
                    )}
                    {!!r.byExercise.length && (
                        <Breakdown title="Sets by exercise" className="panel">
                            {r.byExercise.map((e) => (
                                <Link className="tap" key={e.slug} to={"/exercises/" + e.slug}>
                                    {e.slug.replaceAll("-", " ")} · {e.workingSets} working sets
                                </Link>
                            ))}
                        </Breakdown>
                    )}
                </>
            )}
            {query && (
                <div className="panel progress-list">
                    {Object.entries(sections).map(([name, value]) => (
                        <div key={value}>
                            <button
                                aria-expanded={path === value}
                                onClick={() => {
                                    choose(path === value ? "" : value);
                                    setLifetime(false);
                                }}
                            >
                                {name}
                                <ChevronRight size={18} aria-hidden />
                            </button>
                            {path === value &&
                                (value === "body" ? (
                                    body(q.data?.range)
                                ) : (
                                    <div className="stack">
                                        {value === "personal-records" && (
                                            <label className="row13">
                                                <input
                                                    type="checkbox"
                                                    checked={lifetime}
                                                    onChange={(e) => setLifetime(e.target.checked)}
                                                />{" "}
                                                Lifetime records
                                            </label>
                                        )}
                                        {!detail.data && <State query={detail} />}
                                        {detail.data && <Detail path={path} r={detail.data.result} />}
                                    </div>
                                ))}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function Detail({ path, r }: { path: string; r: Report["result"] }) {
    const maximum = r.groups?.reduce((m, g) => Math.max(m, g.primary), 1) ?? 1;
    return (
        <>
            {path === "muscle-groups" ? (
                <section className="stack">
                    <Body groups={r.groups} />
                    <p>
                        Blue marks primary working sets. More saturated blue indicates more exposure. Unmarked
                        areas have no mapped primary work. Exposure doesn't measure growth or recovery.
                    </p>
                    {!r.groups.length && <p>No attributed working sets yet.</p>}
                    {r.groups.map((g) => (
                        <div key={g.name}>
                            <b>{g.name}</b> · {g.primary} primary · {g.secondary} secondary
                            <progress
                                className="w-full"
                                aria-label={g.name + " primary sets"}
                                value={g.primary}
                                max={maximum}
                            />
                        </div>
                    ))}
                </section>
            ) : (
                <section className="stack">
                    {path === "personal-records" ? (
                        r.exercises.length ? (
                            r.exercises.map((x, i) => (
                                <Breakdown
                                    key={i}
                                    title={
                                        <>
                                            {x.slug.replaceAll("-", " ")} · {x.equipment} · {x.basis} {x.side}
                                        </>
                                    }
                                >
                                    <Facts
                                        value={Object.fromEntries(
                                            Object.entries(x.records).map(([k, v]) => [k, v.value]),
                                        )}
                                    />
                                    <Link className="tap" to={"/exercises/" + x.slug}>
                                        Exercise history
                                    </Link>
                                </Breakdown>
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
                            <Breakdown title="Attendance details">
                                <Facts value={r} />
                            </Breakdown>
                        </>
                    ) : path === "cardio" ? (
                        <>
                            {!r.modalities.length && <p>No cardio recorded.</p>}
                            {r.modalities.map((m) => (
                                <Breakdown
                                    key={m.modality}
                                    title={
                                        <>
                                            {m.modality} ·{" "}
                                            {m.seconds == null
                                                ? "Time unavailable"
                                                : Math.round(m.seconds / 6) / 10 + " min"}
                                            {m.distanceKm != null && " · " + m.distanceKm + " km"}
                                        </>
                                    }
                                >
                                    <Facts value={m} />
                                </Breakdown>
                            ))}
                            {!!r.modalities.length && (
                                <Breakdown title="All cardio data">
                                    <Facts value={r} />
                                </Breakdown>
                            )}
                        </>
                    ) : (
                        <Facts value={r} />
                    )}
                </section>
            )}
        </>
    );
}
