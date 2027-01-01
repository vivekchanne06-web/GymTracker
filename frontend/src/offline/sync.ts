import api from "../api/axios";
import { getErrorMessage, getErrorStatus } from "../utils/apiError";
import { onlineOnly, changed, journal, owner, remember, storageError, type Operation } from "./store";
import type { IWorkoutSession } from "../types/workoutSession.types";

export let syncing = false;
export let unreachable = false;
let timer: number | undefined;
const limit = 6;
export function retryDelay(attempt: number) {
    return Math.min(60000, 1000 * 2 ** attempt) * (0.75 + Math.random() / 2);
}
async function send(op: Operation) {
    const { id, owner: user, workout, at, plan, path, version, method } = op;
    if (
        user !== owner ||
        !/^[a-f0-9]{24}$/.test(workout) ||
        !/^(start|finish|pause|resume|cancel|exercises(\/[\w-]+)*|cardio(\/\d+)?)$/.test(path)
    )
        throw Error("Invalid local operation");
    const start = path === "start";
    const response = await api.request<{ data: IWorkoutSession & { userId: string } }>({
        url: start ? "/workouts/start" : "/workouts/" + workout + "/" + path,
        method,
        headers: start ? { "Idempotency-Key": workout } : undefined,
        data: { ...op.data, version, sync: { id, owner: user, workout, at, plan } },
    });
    const w = response.data.data;
    if (w._id !== workout || w.userId !== user || !Number.isSafeInteger(w.__v) || w.__v < (version ?? -1) + 1)
        throw Error("Unconfirmed server revision");
    return w;
}

async function drain(user: string, manual: boolean) {
    let verified = false;
    while (owner === user) {
        const op = await journal(user, (j) => j.queue[0]);
        if (!op || op.owner !== user || (!manual && (op.blocked || op.attempts >= limit))) return;
        if (!manual && op.next > Date.now()) {
            clearTimeout(timer);
            timer = window.setTimeout(() => sync(), op.next - Date.now());
            return;
        }
        syncing = true;
        changed();
        try {
            if (!verified) {
                const auth = await api.get("/auth/session", { timeout: 6000 });
                if (auth.data.data.userId !== user || owner !== user) return;
                verified = true;
            }
            const remote = await send(op);
            unreachable = false;
            await journal(
                user,
                (j) => {
                    if (j.queue[0]?.id !== op.id) return;
                    j.queue.shift();
                    j.last = Date.now();
                    if (!j.queue.some((item) => item.workout === op.workout)) {
                        delete j.pending[op.workout];
                        if (j.active?._id === op.workout && j.active.__v === remote.__v)
                            j.active.aiRecommendationLink = remote.aiRecommendationLink;
                    }
                },
                true,
            );
            if (remote.status === "In Progress" && remote.aiRecommendationLink)
                window.dispatchEvent(new Event("workout-targets-linked"));
            if (remote.status !== "In Progress") {
                await remember(user, "/ai/recommendations/current", undefined).catch(storageError);
                await remember(user, "/workout-history/" + remote._id, { data: remote }).catch(storageError);
                await remember(user, "/workouts/preview", undefined).catch(storageError);
                void api.get("/dashboard").catch(() => {});
                void api
                    .get("/workout-history", { params: { page: 1, limit: 10, status: remote.status } })
                    .catch(() => {});
                window.dispatchEvent(new Event("workout-synced"));
            }
        } catch (e) {
            const status = getErrorStatus(e);
            if (status === 401 || owner !== user) return;
            const transient = !status || status >= 500 || [408, 429].includes(status);
            unreachable = !status || status >= 500;
            const attempts = manual ? 1 : op.attempts + 1;
            const delay = retryDelay(attempts);
            await journal(
                user,
                (j) => {
                    const head = j.queue[0];
                    if (head?.id !== op.id) return;
                    head.attempts = attempts;
                    head.error = getErrorMessage(e);
                    head.blocked = transient
                        ? undefined
                        : [404, 409].includes(status!)
                          ? "Conflict"
                          : "Failed";
                    head.next = Date.now() + delay;
                },
                true,
            );
            if (transient && attempts < limit) {
                clearTimeout(timer);
                timer = window.setTimeout(() => sync(), delay);
            }
            return;
        }
        manual = false;
    }
}
let running = false;
// Reconnection and a manual retry can overlap while waiting for the journal lock.
let again: { user: string; manual: boolean } | undefined;
export function sync(manual = false) {
    const user = owner;
    if (!user || onlineOnly || document.hidden) return;
    if (running) {
        again = { user, manual: manual || (again?.user === user && again.manual) };
        return;
    }
    running = true;
    const run = () => drain(user, manual);
    const task = navigator.locks ? navigator.locks.request("gymtracker:" + user, run) : run();
    void task.catch(storageError).finally(() => {
        running = syncing = false;
        changed();
        if (again) {
            const retry = again;
            again = undefined;
            if (retry.user === owner) sync(retry.manual);
        }
    });
}

export function monitor() {
    const retry = () => sync();
    const connected = () => {
        unreachable = false;
        void journal(
            owner,
            (j) => {
                const head = j.queue[0];
                if (head && !head.blocked) {
                    head.next = 0;
                    head.attempts = 0;
                }
            },
            true,
        )
            .then(retry)
            .catch(storageError);
    };
    window.addEventListener("online", connected);
    document.addEventListener("visibilitychange", retry);
    const interval = setInterval(retry, 30000);
    retry();
    return () => {
        clearInterval(interval);
        window.removeEventListener("online", connected);
        document.removeEventListener("visibilitychange", retry);
    };
}
