import { useOnline } from "../hooks/useOnline";
import ResumeWorkout from "../components/layout/ResumeWorkout";
import { createPortal } from "react-dom";
import api from "../api/axios";
import type { IWorkoutSession } from "../types/workoutSession.types";
import { useEffect, useState } from "react";
import { journal, owner, storageError, warning, type Journal } from "./store";
import { monitor, sync, syncing, unreachable } from "./sync";
import { confirmAction } from "../utils/confirm";

export default function SyncStatus({ dock }: { dock: HTMLElement | null }) {
    const online = useOnline();
    const [comparison, compare] = useState<{ id: string; message: string; revision?: string; matches?: boolean }>();
    const [row, set] = useState<Journal>();
    useEffect(() => {
        let live = true;
        const refresh = () =>
            void journal(owner, (j) => j)
                .then((j) => {
                    if (live) set(j);
                })
                .catch(() => {
                    if (!warning) storageError();
                    if (live) set({ queue: [], pending: {} });
                });
        const resetReview = () => compare(undefined);
        window.addEventListener("offline", resetReview);
        refresh();
        const stop = monitor();
        window.addEventListener("journal", refresh);
        window.addEventListener("offline", refresh);
        window.addEventListener("online", refresh);
        return () => {
            live = false;
            stop();
            window.removeEventListener("offline", resetReview);
            window.removeEventListener("journal", refresh);
            window.removeEventListener("offline", refresh);
            window.removeEventListener("online", refresh);
        };
    }, []);
    const head = row?.queue[0];
    const local = head && (row?.pending[head.workout] ?? (row?.active?._id === head.workout ? row.active : undefined));
    const reviewed = comparison?.id === head?.id ? comparison : undefined;
    async function serverWorkout() {
        const { data } = await api.get<{ data: IWorkoutSession | null }>("/workouts/active");
        return data.data;
    }
    function revision(remote: IWorkoutSession | null) {
        return remote ? remote._id + "/" + remote.__v : "none";
    }
    async function review() {
        if (!head) return;
        try {
            compare(undefined);
            const remote = await serverWorkout();
            compare({
                id: head.id,
                revision: revision(remote),
                matches: remote?._id === head.workout,
                message: remote
                    ? (remote._id === head.workout ? "Server · " : "Different server workout · ") +
                      remote.split +
                      " · " +
                      remote.exercises.flatMap((e) => e.sets).filter((s) => s.completed).length +
                      " completed sets · started " +
                      new Date(remote.startedAt).toLocaleString()
                    : "No active workout on the server. Check History for a completed workout.",
            });
        } catch {
            compare({ id: head.id, message: "Reconnect to review the server workout." });
        }
    }
    async function resolve() {
        if (
            !head || !online || !reviewed?.revision || syncing ||
            !(await confirmAction(
                "Permanently discard this unsynced workout and its drafts? Export the device copy first.",
            ))
        )
            return;
        try {
            if (revision(await serverWorkout()) !== reviewed.revision) {
                compare({ id: head.id, message: "Server workout changed. Review it again." });
                return;
            }
        } catch {
            compare({ id: head.id, message: "Reconnect to review the server workout." });
            return;
        }
        const discarded = await journal(
            owner,
            (j) => {
                if (j.queue[0]?.id !== head.id || !j.queue[0].blocked || j.queue.length !== row?.queue.length ||
                    JSON.stringify(j.drafts) !== JSON.stringify(row?.drafts)) return false;
                j.queue = j.queue.filter((o) => o.workout !== head.workout);
                delete j.pending[head.workout];
                if (j.active?._id === head.workout) {
                    delete j.active;
                    delete j.drafts;
                }
                return true;
            },
            true,
        );
        if (discarded) location.reload();
        else compare({ id: head.id, message: "Device workout changed. Review it again." });
    }
    function download() {
        const link = document.createElement("a");
        link.download = "workout-" + head?.workout + ".json";
        link.href = URL.createObjectURL(
            new Blob(
                [
                    JSON.stringify(
                        {
                            local,
                            operations: row?.queue.filter((o) => o.workout === head?.workout),
                            drafts: row?.active === local ? row?.drafts : undefined,
                        },
                        null,
                        2,
                    ),
                ],
                { type: "application/json" },
            ),
        );
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
    return (
        <>
            {dock && row?.active?.status === "In Progress" &&
                createPortal(<ResumeWorkout session={row.active} />, dock)}
            <details
                data-ready={!head && !warning && navigator.onLine && !unreachable && !syncing}
                className="sync-status mb-3 text-sm"
                open={head?.blocked ? true : undefined}
            >
                <summary aria-live="polite">
                    {!navigator.onLine || unreachable ? "Offline" : "Online"}
                    <span
                        className={!navigator.onLine && !warning && !head?.blocked ? "offline-detail" : undefined}
                    >
                        {" "}
                        ·{" "}
                        {warning ||
                            (syncing
                                ? "Synchronizing"
                                : head?.blocked === "Conflict"
                                  ? "Conflict requires attention"
                                  : head?.error
                                    ? "Synchronization failed · saved on device"
                                    : head
                                      ? "Changes saved on device"
                                      : row?.drafts?.["gymtracker-active-draft"]
                                        ? "Draft saved on device"
                                        : row?.last
                                          ? "All changes synchronized"
                                          : "Workout sync ready")}
                    </span>
                    {head && " · " + row?.queue.length + " pending"}
                </summary>
                {row?.last && <p>Last sync {new Date(row.last).toLocaleString()}</p>}
                {head?.error && <p>{head.error}</p>}
                <div className="flex flex-wrap gap-2">
                    <button disabled={syncing || !online} onClick={() => sync(true)}>
                        Sync now
                    </button>
                    {head && <button onClick={download}>Export device copy</button>}
                </div>
                {head?.blocked && (
                    <div className="panel">
                        <p>
                            {local?.split} · {local?.status} ·{" "}
                            {local?.exercises.flatMap((e) => e.sets).filter((s) => s.completed).length} completed
                            sets
                        </p>
                        <p>
                            Sync is paused. Keep logging locally or export a copy before resolving.
                        </p>
                        <button onClick={review}>Review server workout</button>
                        {reviewed && <p role="status">{reviewed.message}</p>}
                        {online && reviewed?.revision && (
                            <button disabled={syncing} onClick={() => void resolve().catch(storageError)}>
                                {reviewed.matches ? "Use server version" : "Discard device copy"}
                            </button>
                        )}
                    </div>
                )}
            </details>
        </>
    );
}
