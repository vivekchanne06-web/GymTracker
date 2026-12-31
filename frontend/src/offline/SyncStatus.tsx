import ResumeWorkout from "../components/layout/ResumeWorkout";
import { createPortal } from "react-dom";
import api from "../api/axios";
import type { IWorkoutSession } from "../types/workoutSession.types";
import { useEffect, useState } from "react";
import { journal, owner, storageError, warning, type Journal } from "./store";
import { monitor, sync, syncing, unreachable } from "./sync";
import { confirmAction } from "../utils/confirm";

export default function SyncStatus({ dock }: { dock: HTMLElement | null }) {
    const [comparison, compare] = useState<{ id: string; message: string }>();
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
        refresh();
        const stop = monitor();
        window.addEventListener("journal", refresh);
        window.addEventListener("offline", refresh);
        window.addEventListener("online", refresh);
        return () => {
            live = false;
            stop();
            window.removeEventListener("journal", refresh);
            window.removeEventListener("offline", refresh);
            window.removeEventListener("online", refresh);
        };
    }, []);
    const head = row?.queue[0];
    const local = head && (row?.pending[head.workout] ?? row?.active);
    async function review() {
        if (!head) return;
        try {
            const { data } = await api.get<{ data: IWorkoutSession | null }>("/workouts/active");
            const remote = data.data;
            compare({
                id: head.id,
                message: remote
                    ? "Server · " +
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
            !head ||
            !(await confirmAction(
                "Use the server version? This permanently removes the unsynced device copy of this workout. Export it first.",
            ))
        )
            return;
        await journal(
            owner,
            (j) => {
                if (j.queue[0]?.id !== head.id || j.queue.length !== row?.queue.length)
                    throw Error("Workout changed");
                j.queue = j.queue.filter((o) => o.workout !== head.workout);
                delete j.pending[head.workout];
                if (j.active?._id === head.workout) {
                    delete j.active;
                    delete j.drafts;
                }
            },
            true,
        );
        location.reload();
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
                <button disabled={syncing} onClick={() => sync(true)}>
                    Sync now
                </button>
                {head && <button onClick={download}>Export device copy</button>}
                {head?.blocked && (
                    <div className="panel">
                        <p>
                            {local?.split} · {local?.status} ·{" "}
                            {local?.exercises.flatMap((e) => e.sets).filter((s) => s.completed).length} completed
                            sets
                        </p>
                        <p>
                            Sync is paused. Keep logging locally or export this copy before switching to the
                            server workout.
                        </p>
                        <button onClick={review}>Review server workout</button>
                        {comparison?.id === head.id && <p>{comparison.message}</p>}
                        <button onClick={() => void resolve().catch(storageError)}>Use server version</button>
                    </div>
                )}
            </details>
        </>
    );
}
