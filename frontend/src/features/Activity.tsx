import { useOnline } from "../hooks/useOnline";
import { Footprints } from "lucide-react";
import { useState } from "react";
import { request, useAction, useRead } from "../api/client";
import Sheet from "../components/ui/Sheet";
import { State } from "../components/ui/Kit";
import { confirmAction } from "../utils/confirm";

const fields = [
    ["steps", "Steps", "steps", 500000],
    ["distanceMeters", "Walk / run distance (m)", "m", 1000000],
    ["activeMinutes", "Active minutes", "min", 1440],
] as const;
type Key = typeof fields[number][0];
type Values = Partial<Record<Key, number>>;
type Day = Values & { localDate: string; source: "manual"; timezone: string };
type Report = { days: Day[]; today: string; start: string; end: string; timezone: string; goals: Values };

function measurements(values: Values) {
    return fields.map(([key,,unit]) => (values[key]?.toLocaleString() ?? "—") + " " + unit).join(" · ");
}

function Trends({ report }: { report: Report }) {
    const [metric, select] = useState<Key>("steps");
    const [length, span] = useState(7);
    const days = Array.from({ length }, (_, i) => {
        const date = new Date(report.end);
        date.setUTCDate(date.getUTCDate() - length + i + 1);
        const label = date.toISOString().slice(0, 10);
        return { label, value: report.days.find(d => d.localDate === label)?.[metric] };
    });
    const values = days.flatMap(d => d.value === undefined ? [] : [d.value]);
    const max = Math.max(1, ...values);
    const goal = report.goals[metric];
    return <div className="stack">
        <div className="between">
            <select aria-label="Trend metric" value={metric} onChange={e => select(e.target.value as Key)}>
                {fields.map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <select aria-label="Period" value={length} onChange={e => span(Number(e.target.value))}>
                <option value={7}>7 days</option><option value={30}>30 days</option>
            </select>
        </div>
        <div className="flex h-16 items-end gap-1" aria-hidden>
            {days.map(({label,value}) => <div key={label} className="flex-1 rounded-t"
                title={label + " · " + (value ?? "Unknown")}
                style={{ height: value === undefined ? 2 : Math.max(5, value / max * 100) + "%",
                    background: value === undefined ? "var(--line)" : goal && value >= goal ? "var(--green)" : "var(--teal)" }}/>)}
        </div>
        <small>{days[0].label} – {report.end} · {values.length} {values.length === 1 ? "day" : "days"} recorded<br/>
            Total {values.length ? values.reduce((a,b) => a+b, 0).toLocaleString() : "—"} {fields.find(f => f[0] === metric)?.[2]}
            {goal && " · Current goal met on " + values.filter(n => n >= goal).length + " days"}
        </small>
        {report.days.filter(d => d.localDate >= days[0].label).map(day =>
            <small key={day.localDate}><b>{day.localDate}</b> · {measurements(day)}</small>)}
    </div>;
}

function Editor({ summary, mode, close, saved }: {
    summary: Report; mode: "log" | "goals" | "history"; close: () => void; saved: () => void;
}) {
    const [date, change] = useState(summary.today);
    const goals = mode === "goals";
    const history = mode === "history";
    const q = useRead<Report>(goals ? null : "/activity?end=" + date);
    const action = useAction();
    const day = q.data?.days.find(d => d.localDate === date);
    const values = goals ? summary.goals : day;
    const path = goals ? "/activity/goals" : "/activity/manual/" + date;
    const [empty, warn] = useState(false);
    return <Sheet title={goals ? "Daily goals" : history ? "Activity history" : "Manual activity"}
        onClose={() => { if (!action.busy) close(); }}>
        <div className="stack">
            {!goals && <label>{history ? "Period ending" : "Day"} · {summary.timezone}
                <input type="date" min="1900-01-01" max={summary.today} value={date} disabled={action.busy}
                    onChange={e => { if (e.target.validity.valid && e.target.value) change(e.target.value); }}/>
            </label>}
            <State query={q}/>
            {history && q.data && <Trends report={q.data}/>}
            {!history && (goals || q.data) && <form key={date} className="fields" onSubmit={e => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const body = Object.fromEntries(fields.flatMap(([key]) => form.get(key) ? [[key, Number(form.get(key))]] : []));
                if (!goals && !Object.keys(body).length) return warn(true);
                action.run(async () => { await request(path, "PUT", body); saved(); });
            }}>
                <small>{goals ? "Leave a goal blank to turn it off." :
                    "Enter daily totals. Saving replaces this day. Leave unknown values blank. Today’s summary is saved on this device for offline use."}</small>
                {fields.map(([key,label,,max]) => <label key={key}>{label}
                    <input name={key} type="number" inputMode="numeric" min={goals ? 1 : 0} max={max}
                        defaultValue={values?.[key]} disabled={action.busy}/>
                </label>)}
                {empty && <small role="alert">Enter at least one measurement.</small>}
                <button className="cta" disabled={action.busy}>{goals ? "Save goals" : "Save activity"}</button>
                {day && <button type="button" className="text-danger" disabled={action.busy}
                    onClick={() => action.run(async () => {
                        if (await confirmAction("Delete the manual totals for this day?")) {
                            await request(path, "DELETE"); saved();
                        }
                    })}>Delete entry</button>}
            </form>}
            <State query={action}/>
            <button disabled={action.busy} onClick={close}>Close</button>
        </div>
    </Sheet>;
}

export default function Activity({ settings = false }: { settings?: boolean }) {
    const q = useRead<Report>("/activity/today");
    const [mode, open] = useState<"log" | "goals" | "history" | null>(null);
    const online = useOnline();
    const cached = q.response?.cachedAt;
    const day = q.data?.days[0];
    return <section className="panel stack">
        <h2 className="row13"><Footprints color="var(--teal)" size={20}/>{settings ? "Activity & Health" : "Daily activity"}</h2>
        <State query={q}/>
        {q.data && <>
            {settings && <small>Manual · {q.data.today} · No platform connected · Never synced</small>}
            {settings && <p>Health sync is unavailable. Google sign-in grants no activity permissions.
                Manual activity stays out of AI requests. You can remove each day in the entry form.</p>}
            <div className="grid grid-cols-3 gap-2">
                {fields.map(([key,,unit]) => {
                    const goal = q.data?.goals[key], value = day?.[key];
                    return <div key={key} className="min-w-0 wrap-anywhere">
                        <b className="block" style={{ color: goal && value !== undefined && value >= goal ? "var(--green)" : "var(--teal)" }}>
                            {value?.toLocaleString() ?? "—"} {unit}</b>
                        {goal && <><small>Goal {goal.toLocaleString()}</small>
                            {value !== undefined && <progress aria-label={unit} className="block w-full" max={goal} value={value}
                                style={{ accentColor: value >= goal ? "var(--green)" : "var(--teal)" }}/>}</>}
                    </div>;
                })}
            </div>
            {cached || !online ? <small>Read only · {cached ? "Cached " + new Date(cached).toLocaleString() : "Offline"}
                {online && <button onClick={q.reload}>Refresh</button>}</small> :
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => open("log")}>{day ? "Edit activity" : "Log activity"}</button>
                    <button onClick={() => open("history")}>View trends</button>
                    {settings && <button onClick={() => open("goals")}>Daily goals</button>}
                </div>}
            {mode && online && !cached && <Editor summary={q.data} mode={mode} close={() => open(null)}
                saved={() => { open(null); q.reload(); }}/>}
        </>}
    </section>;
}
