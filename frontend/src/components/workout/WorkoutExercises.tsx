import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Pin, ChevronRight, Ellipsis, Timer, ArrowRight, Check } from "lucide-react";
import { useRead } from "../../api/client";
import { useExercises } from "../../hooks/useExercises";
import { onlineOnly, remember, owner, storageError, readDraft, saveDraft } from "../../offline/store";
import { readExtraExercise, extraExerciseDraftKey } from "../../utils/workoutDraft";
import { Picker } from "../../pages/ExercisesPage";
import { formatTimer } from "../../utils/format";
import { confirmAction } from "../../utils/confirm";
import Sheet from "../ui/Sheet";
import WorkoutSets from "./WorkoutSets";
import {
    type Logging,
    type Outcomes,
    identity,
    seconds,
    plan,
    nameOf,
    pending,
    scopeOf,
    accepted,
} from "./logging";
import type { IWorkoutSessionExercise as Exercise } from "../../types/workoutSession.types";

type Props = {
    log: Logging;
    focus: string;
    pin: string;
    choose: (id: string, scroll?: boolean) => void;
    onPin: (id: string) => void;
};
export default function WorkoutExercises(props: Props) {
    const { log, focus, pin, choose, onPin } = props;
    const { session: s, workout: w, draft } = log;
    const [menu, open] = useState<number>();
    const [picker, pick] = useState<number>();
    const outcomes = useRead<Outcomes>(s.aiRecommendationLink ? "/ai/outcomes/" + s._id : null);
    const first = s.exercises[0];
    const active = s.exercises.some((e, i) => identity(e, i) === focus)
        ? focus
        : first
          ? identity(first, 0)
          : "";
    const close = () => open(undefined);
    async function replace(i: number, slug: string, substitution = false) {
        const e = s.exercises[i];
        if (e.exerciseSlug === slug) {
            pick(undefined);
            close();
            return;
        }
        const result = await w.replaceExercise(i, { newExerciseSlug: slug, substitution });
        if (!result) return;
        const index = result.exercises[i].exerciseSlug === slug ? i : i + 1;
        const next = result.exercises[index];
        const noteKey = "notes-" + identity(e, i) + "/notes";
        if (i === index && e.notes && !draft.fields.has(noteKey)) draft.set(noteKey, e.notes);
        // Pending IDs change on substitution. Park drafts under their original movement.
        const stash = (move: Exercise, n: number) =>
            ["stash", move.plannedSlotIndex ?? i, move.exerciseSlug, move.equipment, move.perSide, n].join(
                "-",
            );
        function transfer(from: string, to: string) {
            for (const [key, value] of [...draft.fields])
                if (key.startsWith(from + "/")) {
                    draft.set(to + key.slice(from.length), value);
                    draft.set(key);
                }
        }
        e.sets.filter(pending).forEach((t, n) => transfer(scopeOf(e, i, t), stash(e, n)));
        next.sets.forEach((t, n) => transfer(stash(next, n), scopeOf(next, index, t)));
        if (i === index) transfer("notes-" + identity(e, i), stash(e, -1));
        transfer(stash(next, -1), "notes-" + identity(next, index));
        if (identity(e, i) === pin && i === index) onPin("");
        choose(identity(next, index), false);
        close();
        pick(undefined);
    }
    return (
        <>
            <section className="aw-list">
                {s.exercises.map((e, i) => {
                    const id = identity(e, i),
                        expanded = id === active || id === pin;
                    const done = e.sets.filter((t) => t.completed).length;
                    const option = plan(e, s);
                    const next = s.exercises.findIndex((x, j) => j > i && !x.skipped && x.sets.some(pending));
                    return (
                        <article id={"move-" + id} key={id}>
                            <div className="aw-line">
                                <button
                                    className="aw-name"
                                    aria-expanded={expanded}
                                    onClick={() => (expanded ? open(i) : choose(id))}
                                >
                                    {!expanded && <span>{String(i + 1).padStart(2, "0")}</span>}
                                    {id === pin && <Pin />}
                                    <strong>{nameOf(e)}</strong>
                                    <span className="aw-end">
                                        {e.skipped ? (
                                            "Skipped"
                                        ) : done === e.sets.length && done ? (
                                            <Check />
                                        ) : (
                                            done + " / " + e.sets.length
                                        )}
                                    </span>
                                    {!expanded && <ChevronRight />}
                                </button>
                                {expanded && (
                                    <button aria-label="Exercise options" onClick={() => open(i)}>
                                        <Ellipsis />
                                    </button>
                                )}
                            </div>
                            {expanded && !e.skipped && (
                                <>
                                    <div className="aw-line aw-sub">
                                        <span>
                                            {option?.minReps
                                                ? option.minReps +
                                                  "–" +
                                                  (option.maxReps ?? option.minReps) +
                                                  " reps"
                                                : option?.minDuration
                                                  ? option.minDuration + "s"
                                                  : e.equipment}
                                            {e.perSide ? " · per side" : ""}
                                        </span>
                                        <button className="aw-end" onClick={() => open(i)}>
                                            <Timer />
                                            Rest {formatTimer(seconds(log, e, i))}
                                        </button>
                                    </div>
                                    <WorkoutSets log={log} index={i} target={accepted(outcomes.data, e)} />
                                    <div className="aw-line aw-actions">
                                        <button
                                            disabled={e.sets.length >= 30}
                                            onClick={() => w.addWorkoutSet(i)}
                                        >
                                            <Plus />
                                            Add set
                                        </button>
                                        {next >= 0 && (
                                            <button
                                                className="aw-end"
                                                onClick={() => choose(identity(s.exercises[next], next))}
                                            >
                                                Next exercise <ArrowRight />
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                            {expanded && e.skipped && (
                                <button onClick={() => w.unskipExercise(i)}>Restore exercise</button>
                            )}
                        </article>
                    );
                })}
            </section>
            <button className="aw-wide" onClick={() => open(-1)}>
                <Plus />
                Add exercise
            </button>
            {menu !== undefined && (
                <Options
                    {...props}
                    index={menu}
                    close={close}
                    browse={() => {
                        close();
                        pick(menu);
                    }}
                    replace={replace}
                />
            )}
            {picker !== undefined && (
                <Picker
                    direct
                    alternatives={s.exercises[picker]?.exerciseSlug}
                    close={() => pick(undefined)}
                    select={async (e) => {
                        if (!onlineOnly)
                            await remember(owner, "/exercises/" + e.slug, { data: e }).catch(storageError);
                        if (picker >= 0) return replace(picker, e.slug, true);
                        const result = await w.addExercise({
                            exerciseSlug: e.slug,
                            sets: 1,
                            perSide: e.perSide,
                        });
                        if (result) {
                            choose(identity(result.exercises.at(-1)!, result.exercises.length - 1));
                            pick(undefined);
                        }
                    }}
                />
            )}
        </>
    );
}

function Options({
    index: i,
    log,
    pin,
    onPin,
    choose,
    close,
    browse,
    replace,
}: Props & {
    index: number;
    close: () => void;
    browse: () => void;
    replace: (i: number, slug: string) => void;
}) {
    const { session: s, draft, workout: w } = log;
    const e = s.exercises[i],
        id = e ? identity(e, i) : "";
    const { exercises, error } = useExercises();
    const [query, search] = useState("");
    const terms = query.trim().toLowerCase().split(/[\s-]+/);
    const filtered = query ? exercises.filter(x => terms.every(t =>
        [x.name, x.slug, x.equipment, ...(x.aliases ?? [])].some(v => v.toLowerCase().includes(t)))) : exercises;
    const alternatives = s.planSnapshot?.day.exercises[e?.plannedSlotIndex ?? -1]?.options.filter(
        (o) => o.exerciseSlug !== e.exerciseSlug,
    );
    const [extra, set] = useState(() => {
        try {
            return readExtraExercise(readDraft(extraExerciseDraftKey), s._id);
        } catch {
            return readExtraExercise(null, s._id);
        }
    });
    function change(v: typeof extra) {
        set(v);
        const raw =
            v.selectedSlug || v.sets !== 3 || v.perSide ? JSON.stringify({ ...v, sessionId: s._id }) : null;
        saveDraft(s._id, extraExerciseDraftKey, raw);
        try {
            if (raw) sessionStorage.setItem(extraExerciseDraftKey, raw);
            else sessionStorage.removeItem(extraExerciseDraftKey);
        } catch {
            /* storage unavailable */
        }
    }
    async function action(p: Promise<unknown>) {
        if (await p) close();
    }
    return (
        <Sheet title={e ? nameOf(e) : "Add exercise"} onClose={close}>
            <button className="sheet-close" onClick={close}>
                Close
            </button>
            {(w.error || error) && <p role="alert">{w.error || error}</p>}
            {!e ? (
                <>
                    <button onClick={browse}>Browse Exercise Library</button>
                    <label>Find exercise
                        <input type="search" value={query} onChange={ev => {
                            search(ev.target.value);
                            change({ ...extra, selectedSlug: "" });
                        }} />
                    </label>
                    <label>
                        Exercise
                        <select
                            aria-label="Extra exercise"
                            value={extra.selectedSlug}
                            onChange={(ev) =>
                                change({
                                    ...extra,
                                    selectedSlug: ev.target.value,
                                    perSide: !!exercises.find((x) => x.slug === ev.target.value)?.perSide,
                                })
                            }
                        >
                            <option value="">Select exercise</option>
                            {filtered.map((x) => (
                                <option key={x.slug} value={x.slug}>
                                    {x.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Sets
                        <input
                            type="number"
                            min={1}
                            max={30}
                            value={extra.sets || ""}
                            onChange={(ev) => change({ ...extra, sets: Number(ev.target.value) })}
                        />
                    </label>
                    <label>
                        <input
                            type="checkbox"
                            checked={extra.perSide}
                            onChange={() => change({ ...extra, perSide: !extra.perSide })}
                        />{" "}
                        Track per side
                    </label>
                    <button
                        className="aw-primary"
                        disabled={
                            !extra.selectedSlug ||
                            !Number.isInteger(extra.sets) ||
                            extra.sets < 1 ||
                            extra.sets > 30
                        }
                        onClick={async () => {
                            const result = await w.addExercise({
                                exerciseSlug: extra.selectedSlug,
                                sets: extra.sets,
                                perSide: extra.perSide,
                            });
                            if (result) {
                                change({ selectedSlug: "", sets: 3, perSide: false });
                                choose(identity(result.exercises.at(-1)!, result.exercises.length - 1));
                                close();
                            }
                        }}
                    >
                        Add to workout
                    </button>
                </>
            ) : (
                <>
                    <button
                        onClick={() => {
                            onPin(id === pin ? "" : id);
                            close();
                        }}
                    >
                        {id === pin ? "Unpin" : "Pin exercise"}
                    </button>
                    <Link to={"/exercises/" + e.exerciseSlug}>Exercise details</Link>
                    {["Machine", "Cable", "Smith Machine", "Plate-loaded Machine", "Selectorized Machine", "Landmine", "Resistance Band"].includes(e.equipment ?? "") &&
                        (e.sets.some(t => t.completed || t.status === "skipped" || t.status === "incomplete") ?
                            <p>Device · {e.equipmentContextId || "Unspecified"}</p> :
                            <form onSubmit={ev => {
                                ev.preventDefault();
                                void action(w.change("exercises/" + i + "/equipment", {
                                    equipmentContextId: new FormData(ev.currentTarget).get("device"),
                                }));
                            }}>
                                <label>Device or setup for comparisons
                                    <input name="device" required maxLength={64} pattern="[a-zA-Z0-9_\-]+" placeholder="Gym-A1" defaultValue={e.equipmentContextId} />
                                </label>
                                <button type="submit">Use device</button>
                            </form>)}
                    <label>
                        Rest in seconds
                        <input
                            type="number"
                            min={0}
                            max={3600}
                            defaultValue={seconds(log, e, i)}
                            onChange={(ev) => {
                                if (ev.target.value && ev.target.validity.valid)
                                    draft.set("rest/" + id, ev.target.value);
                            }}
                        />
                    </label>
                    <button
                        onClick={() => {
                            log.rest.current?.start(seconds(log, e, i));
                            close();
                        }}
                    >
                        Start rest
                    </button>
                    {!e.skipped && e.sets.some(pending) && (
                        <>
                            {!!alternatives?.length && (
                                <select
                                    aria-label="Alternative exercise"
                                    value=""
                                    onChange={(ev) => replace(i, ev.target.value)}
                                >
                                    <option value="">Switch planned exercise</option>
                                    {alternatives.map((o) => (
                                        <option key={o.exerciseSlug} value={o.exerciseSlug}>
                                            {exercises.find((x) => x.slug === o.exerciseSlug)?.name ??
                                                o.exerciseSlug}
                                        </option>
                                    ))}
                                </select>
                            )}
                            <button onClick={browse}>Substitute exercise</button>
                        </>
                    )}
                    <label
                        ref={(node) => {
                            if (node) draft.hydrate(node, s.__v);
                        }}
                        data-draft={"notes-" + id}
                    >
                        Exercise notes
                        <textarea name="notes" defaultValue={e.notes} />
                    </label>
                    <button
                        onClick={async () => {
                            const key = "notes-" + id;
                            if (
                                await w.change("exercises/" + i + "/notes", {
                                    notes: (draft.fields.get(key + "/notes") ?? e.notes) || null,
                                })
                            ) {
                                draft.clear(key);
                                close();
                            }
                        }}
                    >
                        Apply notes
                    </button>
                    <div className="aw-line">
                        {[-1, 1].map((n) => (
                            <button
                                key={n}
                                disabled={!s.exercises[i + n]}
                                onClick={() => action(w.reorderExercises({ fromIndex: i, toIndex: i + n }))}
                            >
                                Move {n < 0 ? "up" : "down"}
                            </button>
                        ))}
                    </div>
                    <button onClick={() => action(e.skipped ? w.unskipExercise(i) : w.skipExercise(i))}>
                        {e.skipped ? "Restore" : "Skip"} exercise
                    </button>
                    <button
                        className="aw-danger"
                        onClick={async () => {
                            if (
                                (await confirmAction("Remove this exercise and its entries?")) &&
                                (await w.removeExercise(i))
                            ) {
                                e.sets.forEach((t) => draft.clear(scopeOf(e, i, t)));
                                draft.clear("notes-" + id);
                                close();
                            }
                        }}
                    >
                        Remove exercise
                    </button>
                </>
            )}
        </Sheet>
    );
}
