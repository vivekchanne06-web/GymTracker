import { useState, useRef, useLayoutEffect } from "react";
import { Check, MoreVertical } from "lucide-react";
import Sheet from "../ui/Sheet";
import { useRead } from "../../api/client";
import { confirmAction } from "../../utils/confirm";
import type {
    IWorkoutSet as Set,
    IWorkoutSessionExercise as Exercise,
    UpdateWorkoutSetInput,
} from "../../types/workoutSession.types";
import { type Logging, scopeOf, seconds, totals, pending, working, accepted } from "./logging";

type Previous = Set & Pick<Exercise, "trackingType" | "equipment" | "perSide" | "equipmentContextId">;
type Props = { log: Logging; index: number; target: ReturnType<typeof accepted> };
const labels = {
    weight: "Total kg",
    equipmentWeight: "Starting resistance",
    reps: "Reps",
    durationSeconds: "Sec",
    distance: "Km",
    resistance: "Level",
    speed: "Speed (km/h)",
    incline: "Incline (%)",
    additionalWeight: "Added load",
    assistanceWeight: "Assistance",
    assistanceLevel: "Assist level",
    rpe: "RPE",
    rir: "RIR",
    actualRestSeconds: "Rest (sec)",
    left: "Left",
    right: "Right",
};
type Metric = keyof typeof labels;
function defaultBasis(e: Exercise, t: Set) {
    return t.loadBasis ?? (e.equipment === "Dumbbell" && t.weight == null && !t.completed
        ? "per-dumbbell" : "total-external");
}
function count(e: Exercise) {
    return ["single-arm-dumbbell-row", "concentration-curl", "dumbbell-preacher-curl", "goblet-squat",
        "overhead-dumbbell-extension", "dumbbell-pullover", "dumbbell-leaning-lateral-raise",
        "dumbbell-cross-body-hammer-curl", "dumbbell-triceps-kickback", "dumbbell-hip-thrust",
        "dumbbell-single-leg-glute-bridge", "dumbbell-suitcase-carry", "dumbbell-renegade-row"].includes(e.exerciseSlug) ? 1 : 2;
}
function core(e: Exercise): Metric[] {
    const type = e.trackingType;
    const result: Metric[] = [];
    if (e.exerciseSlug.startsWith("weighted-")) result.push("additionalWeight");
    if (type.includes("Weight")) result.push("weight");
    if (type.includes("Resistance")) result.push(e.exerciseSlug.includes("assisted-") ? "assistanceLevel" : "resistance");
    if (type.includes("Distance")) result.push("distance");
    result.push(type.includes("Reps") ? "reps" : "durationSeconds");
    return result;
}
export default function WorkoutSets(props: Props) {
    const { log, index, target } = props;
    const e = log.session.exercises[index];
    const history = useRead<{ sets: Previous[] }>(
        "/exercises/" + e.exerciseSlug + "/previous?workingOnly=true",
    );
    const previous =
        history.data?.sets.filter(
            (p) =>
                p.equipment === e.equipment &&
                p.trackingType === e.trackingType &&
                !!p.perSide === !!e.perSide &&
                (p.equipmentContextId ?? null) === (e.equipmentContextId ?? null),
        ) || [];
    const first = e.sets.find(pending);
    const columns = core(e);
    const [, refreshLabels] = useState(0);
    const mixed = e.sets.some((t) => {
        const key = scopeOf(e, index, t);
        const unit = log.draft.fields.get(key + "/loadUnit") ?? t.loadUnit ?? "kg";
        const basis = log.draft.fields.get(key + "/loadBasis") ?? defaultBasis(e, t);
        return unit !== "kg" || basis !== "total-external";
    });
    let n = 0;
    return (
        <div className={"aw-grid aw-cols-" + columns.length}>
            {target && <p className="aw-target">Target · {target.text}</p>}
            <div className="aw-row aw-label">
                <span>Set</span>
                <span>Previous</span>
                {columns.map((k) => (
                    <span key={k}>{k === "weight" && mixed ? "Load" : k === "additionalWeight" ? "+ load" : k === "assistanceLevel" ? "Assist" : labels[k]}</span>
                ))}
                <span>Done</span>
            </div>
            {e.sets.map((t) => (
                <Row
                    {...props}
                    key={t.setId || t.setNumber}
                    set={t}
                    refreshLabels={() => refreshLabels((v) => v + 1)}
                    current={first === t}
                    previous={working(t) && t.status !== "skipped" ? previous[n++] : undefined}
                />
            ))}
        </div>
    );
}
function Row({
    log,
    index,
    set: t,
    refreshLabels,
    current,
    previous: p,
    target,
}: Props & { refreshLabels: () => void; set: Set; current: boolean; previous?: Previous }) {
    const { session, workout: w, draft, rest } = log,
        e = session.exercises[index];
    const id = scopeOf(e, index, t);
    const row = useRef<HTMLFormElement>(null);
    useLayoutEffect(() => {
        const form = row.current;
        if (!form) return;
        draft.hydrate(form, session.__v);
        const sheet = form.nextElementSibling;
        if (sheet instanceof HTMLDialogElement) draft.hydrate(sheet, session.__v);
    });
    const [open, show] = useState(false);
    const [editing, edit] = useState(false);
    const dirty = editing || [...draft.fields.keys()].some((k) => k.startsWith(id + "/"));
    const [version, refresh] = useState(0);
    const [error, warn] = useState("");
    const reps = e.trackingType.includes("Reps"),
        combined = reps ? "reps" : "durationSeconds";
    const skipped = t.status === "skipped";
    const main = core(e);
    const extras: Metric[] = ["rpe", "rir", "actualRestSeconds"];
    if (!reps && (e.exerciseType === "Cardio" || main.includes("distance") || main.includes("resistance")))
        for (const key of ["distance", "speed", "incline", "resistance"] as const)
            if (!main.includes(key)) extras.push(key);
    if (
        e.exerciseType === "Calisthenics" ||
        (e.equipment === "Bodyweight" && !["Mobility", "Cardio"].includes(e.exerciseType || ""))
    )
        extras.push("additionalWeight", "assistanceWeight");
    else if (reps && (main.includes("resistance") || main.includes("assistanceLevel"))) extras.push("assistanceWeight");
    if (main.includes("additionalWeight")) extras.splice(extras.indexOf("additionalWeight"), 2);
    if (main.includes("assistanceLevel") && extras.includes("additionalWeight"))
        extras.splice(extras.indexOf("additionalWeight"), 1);
    const raw = (s: Set, k: Metric) => (k === "left" || k === "right" ? s[k]?.[combined] : k === "assistanceLevel" ? s.assistanceLevel ?? s.resistance : s[k]);
    const value = (k: Metric) => draft.fields.get(id + "/" + k) ?? String(raw(t, k) ?? "");
    const unit = draft.fields.get(id + "/loadUnit") ?? t.loadUnit ?? "kg";
    const type = draft.fields.get(id + "/setType") ?? t.setType ?? (t.isWarmup ? "warm-up" : "working");
    const basis = draft.fields.get(id + "/loadBasis") ?? defaultBasis(e, t);
    const separate =
        e.perSide &&
        (draft.fields.get(id + "/separate") ?? (value("left") || value("right") ? "yes" : "no")) === "yes";
    const metrics: Metric[] = separate ? [...main.slice(0, -1), "left", "right"] : main;
    const update = () => refresh((x) => x + 1);
    const close = () => {
        show(false);
        refreshLabels();
        update();
    };
    function field(k: Metric) {
        return (
            <input
                key={k + version}
                name={k}
                aria-label={"Set " + t.setNumber + " " + (k === "weight" ? unit : labels[k])}
                placeholder="–"
                type="number"
                inputMode={
                    k === "reps" || k === "rir" || (reps && ["left", "right"].includes(k))
                        ? "numeric"
                        : "decimal"
                }
                step="any"
                min={0}
                defaultValue={raw(t, k) ?? ""}
                onFocus={(ev) => ev.currentTarget.select()}
            />
        );
    }
    function copy(values: Record<string, string>) {
        for (const [k, v] of Object.entries(values)) draft.set(id + "/" + k, v);
        update();
        warn("");
    }
    async function submit() {
        const data: UpdateWorkoutSetInput = {
            completed: true,
            setType: type,
            notes: draft.fields.get(id + "/notes") ?? t.notes,
        };
        const load = main.includes("weight");
        if (load || value("additionalWeight") || value("assistanceWeight")) data.loadUnit = unit;
        if (load) {
            if (t.loadBasis || basis !== "total-external" || t.weight == null) data.loadBasis = basis;
            if (basis === "per-side" && value("equipmentWeight") !== "") {
                const start = Number(value("equipmentWeight"));
                if (!Number.isFinite(start) || start < 0) return warn("Check starting resistance.");
                data.equipmentWeight = start;
            } else if (t.equipmentWeight != null) Object.assign(data, { equipmentWeight: null });
            if (basis === "per-dumbbell")
                data.implementCount = Number(
                    draft.fields.get(id + "/implementCount") ?? t.implementCount ?? count(e),
                );
            else if (t.implementCount) Object.assign(data, { implementCount: null });
        }
        const band = draft.fields.get(id + "/band") ?? t.band;
        if (band?.trim()) data.band = band.trim();
        else if (t.band) Object.assign(data, {band: null});
        for (const k of [...metrics, ...extras]) {
            const v = value(k);
            if (!v) {
                if (metrics.includes(k) && !((k === "resistance" || k === "assistanceLevel") && (value("assistanceWeight") || data.band)))
                    return warn("Enter " + labels[k].toLowerCase() + ".");
                if (t[k] != null) Object.assign(data, { [k]: null });
                continue;
            }
            const num = Number(v);
            if (
                (["left", "right", "reps", "durationSeconds", "distance"].includes(k) && !num) ||
                !Number.isFinite(num) ||
                num < 0 ||
                (["reps", "rir"].includes(k) && !Number.isSafeInteger(num)) ||
                (k === "rpe" && num > 10) ||
                (["left", "right"].includes(k) && reps && !Number.isInteger(num))
            )
                return warn("Check " + labels[k] + ".");
            if (k === "left" || k === "right") data[k] = { ...t[k], [combined]: num };
            else data[k] = num;
        }
        for (const k of separate ? ([combined] as const) : (["left", "right"] as const))
            if (t[k] != null) Object.assign(data, { [k]: null });
        if (data.assistanceLevel != null && data.assistanceWeight != null) return warn("Choose a level or assistance weight.");
        if (main.includes("assistanceLevel") && t.resistance != null) Object.assign(data, {resistance: null});
        if (data.additionalWeight != null && data.assistanceWeight != null)
            return warn("Choose added load or assistance.");
        if (data.additionalWeight != null) data.loadBasis = "added-bodyweight";
        else if (data.assistanceWeight != null) data.loadBasis = "assistance";
        else if (t.loadBasis === "added-bodyweight" || t.loadBasis === "assistance") Object.assign(data, { loadBasis: null });
        draft.flush();
        const result = await w.updateWorkoutSet(index, t.setNumber, data);
        if (!result) return;
        draft.clear(id);
        edit(false);
        warn("");
        close();
        if (!t.completed) {
            const time = seconds(log, e, index);
            if (log.auto && totals(result).remaining && time > 0) rest.current?.start(time, id);
            else rest.current?.stop();
        }
    }
    async function undo() {
        if (await w.updateWorkoutSet(index, t.setNumber, { completed: false })) {
            rest.current?.stop(id);
            warn("");
            close();
        }
    }
    const historyKeys: Metric[] = p?.left && p.right ? [...main.slice(0, -1), "left", "right"] : [...main];
    const extraLoad =
        p?.additionalWeight != null
            ? "additionalWeight"
            : p?.assistanceWeight != null
              ? "assistanceWeight"
              : undefined;
    if (p && extraLoad === "assistanceWeight" && p.assistanceLevel == null && p.resistance == null &&
        historyKeys.includes("assistanceLevel")) historyKeys.splice(historyKeys.indexOf("assistanceLevel"), 1);
    if (extraLoad && !historyKeys.includes(extraLoad)) historyKeys.unshift(extraLoad);
    const canCopy =
        p &&
        type === "working" &&
        (!["Machine", "Cable", "Smith Machine", "Plate-loaded Machine", "Selectorized Machine", "Landmine"].includes(e.equipment ?? "") || !!e.equipmentContextId) &&
        (basis !== "per-side" || String(p.equipmentWeight ?? "") === value("equipmentWeight")) &&
        (!p.band || p.band === (draft.fields.get(id + "/band") ?? t.band)) &&
        (!extraLoad || ((extras.includes(extraLoad) || main.includes(extraLoad)) && (p.loadUnit || "kg") === unit)) &&
        (!extraLoad || !value(extraLoad === "additionalWeight" ? "assistanceWeight" : "additionalWeight")) &&
        (!main.includes("weight") ||
            ((p.loadUnit || "kg") === unit &&
                (p.loadBasis || "total-external") === basis &&
                (basis !== "per-dumbbell" || p.implementCount === Number(draft.fields.get(id + "/implementCount") ?? t.implementCount ?? count(e))))) &&
        historyKeys.every((k) => raw(p, k) != null);
    const summary = canCopy
        ? historyKeys
              .map((k) =>
                  k === extraLoad ? (k === "additionalWeight" ? "+" : "−") + raw(p, k) + unit : raw(p, k),
              )
              .join(p.left ? " / " : " × ")
        : "—";
    return (
        <>
            <form
                ref={row}
                className="aw-row"
                data-draft={id}
                onInput={() => {
                    if (error) warn("");
                    if (t.completed) edit(true);
                }}
                data-complete={t.completed}
                onSubmit={(ev) => {
                    ev.preventDefault();
                    if (t.completed && !dirty) void undo();
                    else void submit();
                }}
            >
                <button
                    type="button"
                    aria-label={"Set " + t.setNumber + " options"}
                    onClick={() => show(true)}
                >
                    {type === "working"
                        ? t.setNumber
                        : type === "warm-up"
                          ? "W"
                          : type[0].toUpperCase() + t.setNumber}
                    <MoreVertical size={12} />
                </button>
                {skipped ? (
                    <button
                        type="button"
                        style={{ gridColumn: "2/-1" }}
                        onClick={() => w.updateWorkoutSet(index, t.setNumber, { status: "pending" })}
                    >
                        Skipped · Restore
                    </button>
                ) : (
                    <>
                        <button
                            className="aw-prev"
                            aria-label={"Copy previous " + summary}
                            type="button"
                            disabled={!canCopy}
                            onClick={() => {
                                if (p) {
                                    if (e.perSide) draft.set(id + "/separate", p.left ? "yes" : "no");
                                    copy(Object.fromEntries(historyKeys.map((k) => [k, String(raw(p, k))])));
                                }
                            }}
                        >
                            {summary}
                        </button>
                        {main.map((k) =>
                            k === combined && separate ? (
                                <div className="aw-sides" key={k}>
                                    {(["left", "right"] as const).map((side) => (
                                        <label key={side}>
                                            {side === "left" ? "L" : "R"}
                                            {field(side)}
                                        </label>
                                    ))}
                                </div>
                            ) : (
                                <div key={k}>
                                    {field(k)}
                                    {k === combined && !main.includes("additionalWeight") &&
                                        (value("additionalWeight") || value("assistanceWeight")) && (
                                            <small>
                                                {value("additionalWeight")
                                                    ? "+" + value("additionalWeight")
                                                    : "−" + value("assistanceWeight")}
                                                {unit}
                                            </small>
                                        )}
                                    {k === "additionalWeight" && <small>{unit}</small>}
                                    {k === "weight" && (unit !== "kg" || basis !== "total-external") && (
                                        <small>
                                            {unit}
                                            {basis === "per-dumbbell"
                                                ? " each"
                                                : basis === "per-side"
                                                  ? " / side"
                                                  : ""}
                                        </small>
                                    )}
                                </div>
                            ),
                        )}
                        <button
                            type="submit"
                            value="complete"
                            className={
                                t.completed && !dirty
                                    ? "aw-check"
                                    : current || dirty
                                      ? "aw-primary"
                                      : "aw-outline"
                            }
                            aria-label={
                                t.completed && !dirty
                                    ? "Undo set " + t.setNumber
                                    : "Done · set " + t.setNumber
                            }
                        >
                            {t.completed && !dirty ? <Check /> : "Done"}
                        </button>
                    </>
                )}
            </form>
            {error && !open && <p role="alert">{error}</p>}
            {open && (
                <Sheet title={"Set " + t.setNumber} onClose={close}>
                    <button className="sheet-close" onClick={close}>
                        Close
                    </button>
                    {(error || w.error) && <p role="alert">{error || w.error}</p>}
                    {t.completed && <button onClick={undo}>Undo completion</button>}
                    {!t.completed &&
                        target &&
                        type === "working" &&
                        !separate &&
                        unit === "kg" &&
                        basis === "total-external" &&
                        main.every((k) => !value(k) && target.values[k]) && (
                            <button
                                onClick={() => {
                                    copy(Object.fromEntries(main.map((k) => [k, target.values[k]])));
                                    close();
                                }}
                            >
                                Use target · {target.text}
                            </button>
                        )}
                    <div data-draft={id} className="aw-fields">
                        <label>
                            Set type
                            <select
                                name="setType"
                                defaultValue={t.setType || (t.isWarmup ? "warm-up" : "working")}
                            >
                                {["working", "warm-up", "drop", "back-off", "failure"].map((v) => (
                                    <option key={v}>{v}</option>
                                ))}
                            </select>
                        </label>
                        {(main.includes("weight") || main.includes("additionalWeight") || extras.includes("additionalWeight") || extras.includes("assistanceWeight")) && (
                            <label>
                                Load unit
                                <select name="loadUnit" defaultValue={t.loadUnit || "kg"}>
                                    <option>kg</option>
                                    <option>lb</option>
                                </select>
                            </label>
                        )}
                        {main.includes("weight") && e.equipment === "Dumbbell" && (
                            <>
                                <label>
                                    Reading
                                    <select
                                        name="loadBasis"
                                        defaultValue={defaultBasis(e, t)}
                                        onChange={update}
                                    >
                                        <option value="total-external">Total</option>
                                        <option value="per-dumbbell">Per dumbbell</option>
                                    </select>
                                </label>
                                {basis === "per-dumbbell" && (
                                    <label>
                                        Dumbbells
                                        <select name="implementCount" defaultValue={t.implementCount ?? count(e)}>
                                            <option>1</option>
                                            <option>2</option>
                                        </select>
                                    </label>
                                )}
                            </>
                        )}
                        {e.equipment === "Smith Machine" && !e.perSide && (
                            <>
                                <label>Reading
                                    <select name="loadBasis" defaultValue={defaultBasis(e, t)} onChange={update}>
                                        <option value="total-external">Total including starting resistance</option>
                                        <option value="per-side">Plates per side</option>
                                    </select>
                                </label>
                                {basis === "per-side" && <label>Starting resistance ({unit})
                                    {field("equipmentWeight")}
                                    Leave blank if unknown. Volume and load records require this value.
                                </label>}
                            </>
                        )}
                        {e.equipment === "Resistance Band" && (main.includes("resistance") || main.includes("assistanceLevel")) &&
                            <label>Band identifier<input name="band" maxLength={80} defaultValue={t.band} /></label>}
                        {extras.map((k) => (
                            <label key={k}>
                                {labels[k]}
                                {field(k)}
                            </label>
                        ))}
                    </div>
                    {e.perSide && (
                        <label>
                            <input
                                type="checkbox"
                                checked={separate}
                                onChange={() => {
                                    draft.set(id + "/separate", separate ? "no" : "yes");
                                    update();
                                }}
                            />{" "}
                            Separate left and right
                        </label>
                    )}
                    <label data-draft={id}>
                        Set notes
                        <textarea name="notes" defaultValue={t.notes} />
                    </label>
                    {t.completed && (
                        <button className="aw-primary" onClick={submit}>
                            Apply correction
                        </button>
                    )}
                    {!t.completed && (
                        <button
                            onClick={async () => {
                                if (
                                    await w.updateWorkoutSet(index, t.setNumber, {
                                        status: skipped ? "pending" : "skipped",
                                    })
                                )
                                    close();
                            }}
                        >
                            {skipped ? "Restore" : "Skip"} set
                        </button>
                    )}
                    <div className="aw-line">
                        {[-1, 1].map((d) => (
                            <button
                                key={d}
                                disabled={!e.sets[t.setNumber - 1 + d]}
                                onClick={async () => {
                                    if (
                                        await w.change("exercises/" + index + "/sets/reorder", {
                                            fromSetNumber: t.setNumber,
                                            toSetNumber: t.setNumber + d,
                                        })
                                    )
                                        close();
                                }}
                            >
                                Move {d < 0 ? "up" : "down"}
                            </button>
                        ))}
                    </div>
                    <button
                        className="aw-danger"
                        onClick={async () => {
                            if (
                                (await confirmAction("Remove this set?")) &&
                                (await w.removeWorkoutSet(index, t.setNumber))
                            ) {
                                draft.clear(id);
                                rest.current?.stop(id);
                            }
                        }}
                    >
                        Remove set
                    </button>
                </Sheet>
            )}
        </>
    );
}
