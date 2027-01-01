import { onlineOnly, journal, owner, cached, restoreDrafts, type Operation } from "./store.ts";
import type { IWorkoutSession as Workout, IWorkoutSet, ICardioSession } from "../types/workoutSession.types";
import type { IExercise } from "../types/exercise.types";

type Change = Partial<IWorkoutSet> & {
    equipmentContextId?: string;
    exerciseSlug?: string;
    newExerciseSlug?: string;
    sets?: number;
    perSide?: boolean;
    fromIndex?: number;
    toIndex?: number;
    fromSetNumber?: number;
    toSetNumber?: number;
    outcome?: string;
};
type Preview = Workout & { plan?: string; localDate?: string; timezone?: string };
const objectId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);
const newSet = (setNumber: number): IWorkoutSet => ({
    setNumber,
    setId: objectId(),
    completed: false,
    setType: "working",
});
function move<T>(items: T[], from: number, to: number) {
    items.splice(to, 0, items.splice(from, 1)[0]);
}
function apply(w: Workout, path: string, d: Change, method: string, now: string, ex?: IExercise) {
    const [group, index, action, ref] = path.split("/");
    const i = Number(index);
    const current = w.exercises[i];
    if (group === "pause") w.pausedAt = now;
    else if (["finish", "cancel", "resume"].includes(group)) {
        if (w.pausedAt)
            w.pausedDurationMs = (w.pausedDurationMs ?? 0) + Date.parse(now) - Date.parse(w.pausedAt);
        delete w.pausedAt;
        if (group === "cancel") w.status = "Cancelled";
        if (group === "finish") {
            w.status = d.outcome === "partial" ? "Partially Completed" : "Completed";
            w.completedAt = now;
            w.notes = d.notes;
        }
    } else if (group === "cardio") {
        if (method === "POST") w.cardio.push(d as ICardioSession);
        else if (method === "DELETE") w.cardio.splice(i, 1);
        else Object.assign(w.cardio[i], d);
    } else if (index === "reorder") move(w.exercises, d.fromIndex!, d.toIndex!);
    else if (!index || action === "replace") {
        if (!ex) throw Error("Exercise unavailable in this device’s catalog.");
        const retained =
            current?.sets.filter((s) => s.completed || s.status === "skipped" || s.status === "incomplete") ??
            [];
        const remaining = current?.sets.filter((s) => !retained.includes(s));
        if (!remaining?.length && current) throw Error("Add an unfinished set before replacing.");
        const slot = w.planSnapshot?.day.exercises[current?.plannedSlotIndex ?? -1];
        const option = slot?.options.find((o) => o.exerciseSlug === ex.slug);
        const replacement = {
            exerciseId: objectId(),
            exerciseSlug: ex.slug,
            exerciseName: ex.name,
            trackingType: ex.trackingType,
            primaryMuscles: ex.primaryMuscles,
            equipment: ex.equipment,
            exerciseType: ex.exerciseType,
            perSide: d.perSide ?? option?.perSide ?? ex.perSide ?? false,
            skipped: false,
            plannedRestSeconds: option?.restSeconds ?? current?.plannedRestSeconds,
            plannedSlotIndex: current?.plannedSlotIndex,
            slotName: current?.slotName,
            sets:
                remaining?.map((s, n) => ({ ...newSet(n + 1), setType: s.setType, isWarmup: s.isWarmup })) ??
                Array.from({ length: d.sets ?? 3 }, (_, n) => newSet(n + 1)),
        };
        if (!current) w.exercises.push(replacement);
        else if (retained.length) {
            current.sets = retained.map((s, n) => ({ ...s, setNumber: n + 1 }));
            w.exercises.splice(i + 1, 0, replacement);
        } else w.exercises[i] = replacement;
    } else if (action === "sets") {
        const sets = current.sets;
        if (ref === "reorder") move(sets, d.fromSetNumber! - 1, d.toSetNumber! - 1);
        else if (method === "POST") sets.push(newSet(sets.length + 1));
        else if (method === "DELETE") sets.splice(Number(ref) - 1, 1);
        else {
            const set = sets[Number(ref) - 1];
            for (const [key, value] of Object.entries(d)) {
                if (value === null) Reflect.deleteProperty(set, key);
                else Reflect.set(set, key, value);
            }
            set.status = d.status ?? (set.completed ? "completed" : "pending");
            set.isWarmup = set.setType === "warm-up";
            if ([set.weight, set.additionalWeight, set.assistanceWeight].filter((v) => v != null).length > 1)
                throw Error("Choose one load or assistance value.");
            if (set.completed) {
                const type = current.trackingType;
                const sides = [set.left, set.right].filter((s) => s != null);
                const values = sides.length ? sides : [set];
                if (type.includes("Reps") && values.some((s) => !s.reps)) throw Error("Enter repetitions.");
                if (type.includes("Duration") && values.some((s) => !s.durationSeconds))
                    throw Error("Enter seconds.");
                if (
                    type.includes("Weight") &&
                    set.weight == null &&
                    set.additionalWeight == null &&
                    set.assistanceWeight == null
                )
                    throw Error("Enter weight.");
                if (type.includes("Distance") && !set.distance) throw Error("Enter distance.");
                if (type.includes("Resistance") && set.resistance == null && set.assistanceWeight == null && set.assistanceLevel == null && !set.band)
                    throw Error("Enter resistance.");
            }
        }
        sets.forEach((s, n) => (s.setNumber = n + 1));
    } else if (action === "equipment") {
        if (!d.equipmentContextId || !/^[a-zA-Z0-9_-]{1,64}$/.test(d.equipmentContextId) ||
            current.sets.some(s => s.completed || s.status === "incomplete" || s.status === "skipped"))
            throw Error("Choose the device before logging.");
        current.equipmentContextId = d.equipmentContextId;
    } else if (action === "notes") current.notes = d.notes;
    else if (method === "DELETE") w.exercises.splice(i, 1);
    else current.skipped = action === "skip";
    w.updatedAt = now;
    w.__v++;
}

function command(workout: string, path: string, data: object, method: string): Operation {
    return {
        owner,
        workout,
        path,
        data,
        method,
        id: crypto.randomUUID(),
        at: Date.now(),
        attempts: 0,
        next: 0,
    };
}
export async function begin(mode: string, preview?: Preview) {
    const op = command(objectId(), "start", { mode }, "POST");
    if (mode === "scheduled") {
        if (
            !preview?.plan ||
            preview.localDate !==
                new Intl.DateTimeFormat("sv-SE", { timeZone: preview.timezone }).format(op.at)
        )
            throw Error("Refresh today’s schedule online or start freestyle.");
        op.plan = preview.plan;
    }
    const now = new Date(op.at).toISOString();
    const w = {
        planName: "Freestyle",
        split: "Freestyle",
        day: 1,
        exercises: [],
        ...preview,
        _id: op.workout,
        __v: 0,
        startedAt: now,
        createdAt: now,
        updatedAt: now,
        status: "In Progress",
        cardio: [],
    } as Workout;
    return journal(
        op.owner,
        (j) => {
            if (j.active) throw Error("Resume your active workout first.");
            if (
                op.plan &&
                Object.values(j.pending).some(
                    (s) => (s as Preview).localDate === preview?.localDate && s.status === "Completed",
                )
            )
                throw Error("Today’s workout is awaiting synchronization.");
            j.active = w;
            j.drafts = {};
            j.queue.push(op);
            return w;
        },
        true,
    );
}
export async function edit(snapshot: Workout, path: string, data: Change, method: string) {
    const op = command(snapshot._id, path, data, method);
    op.version = snapshot.__v;
    const slug = data.exerciseSlug ?? data.newExerciseSlug;
    const exercise = slug
        ? ((await cached<{ data: IExercise }>(op.owner, "/exercises/" + slug))?.value.data ??
          (await cached<{ data: IExercise[] }>(op.owner, "/exercises"))?.value.data.find(
              (e) => e.slug === slug,
          ))
        : undefined;
    return journal(
        op.owner,
        (j) => {
            const w = j.active;
            if (!w || w._id !== snapshot._id || w.__v !== snapshot.__v)
                throw Error("Workout changed in another tab. Refresh before editing.");
            if (exercise && exercise.slug === w.exercises[Number(path.split("/")[1])]?.exerciseSlug) return w;
            apply(w, path, data, method, new Date(op.at).toISOString(), exercise);
            // Keep unsubmitted fields bound to this same local snapshot across a crash
            // between transaction commit and the next React layout effect.
            const raw = j.drafts?.["gymtracker-active-draft"];
            if (raw && j.drafts) {
                const draft = JSON.parse(raw);
                if (draft.sessionId === w._id && draft.revision === op.version)
                    j.drafts["gymtracker-active-draft"] = JSON.stringify({ ...draft, revision: w.__v });
            }
            j.queue.push(op);
            if (w.status !== "In Progress") {
                j.pending[w._id] = w;
                j.active = null;
                j.drafts = {};
            }
            return w;
        },
        true,
    );
}

export async function recover(fetchActive: () => Promise<Workout | null>) {
    if (onlineOnly) return fetchActive();
    const user = owner;
    const local = await journal(user, (j) => j);
    if (
        local.queue.length ||
        (local.active &&
            (local.drafts?.["gymtracker-active-draft"] || local.drafts?.["gymtracker-extra-exercise"]))
    ) {
        restoreDrafts(local.drafts);
        return local.active ?? null;
    }
    let remote: Workout | null;
    try {
        remote = await fetchActive();
    } catch (error) {
        if (owner !== user || local.active === undefined) throw error;
        remote = local.active;
    }
    return journal(
        user,
        (j) => {
            if (
                !j.queue.length &&
                j.last === local.last &&
                !j.drafts?.["gymtracker-active-draft"] &&
                !j.drafts?.["gymtracker-extra-exercise"]
            ) {
                if (remote?._id !== j.active?._id || remote?.__v !== j.active?.__v) {
                    j.active = remote;
                    j.drafts = {};
                } else if (remote && j.active) j.active.aiRecommendationLink = remote.aiRecommendationLink;
            }
            restoreDrafts(j.drafts);
            return j.active ?? null;
        },
        true,
    );
}
