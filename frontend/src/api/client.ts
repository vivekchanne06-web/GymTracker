import { useCallback, useEffect, useState, useRef } from "react";
import api from "./axios";
import { getErrorMessage } from "../utils/apiError";

export type Envelope<T> = {
    cachedAt?: number;
    data: T;
    id?: string;
    state?: string;
    reused?: boolean;
    pagination?: { total: number; totalPages: number };
    nextCursor?: string;
};
export async function request<T = void>(url: string, method = "GET", data?: unknown, signal?: AbortSignal) {
    return (
        await api.request<Envelope<T>>({
            url,
            method,
            data,
            signal,
            headers:
                method === "POST" && (url === "/workouts/start" || url.endsWith("/sets")) && crypto.randomUUID
                    ? { "Idempotency-Key": crypto.randomUUID() }
                    : undefined,
            timeout: url.startsWith("/ai/") ? 100000 : 15000,
        })
    ).data;
}
type Read<T> = { key: string; response?: Envelope<T>; error?: string };
export function useRead<T>(path: string | null, retainOnRefresh = false) {
    const [seq, bump] = useState(0);
    const key = path + "#" + seq;
    const [state, set] = useState<Read<T>>({ key: "" });
    useEffect(() => {
        if (!path) return;
        const controller = new AbortController();
        request<T>(path, "GET", undefined, controller.signal).then(
            (response) => {
                if (!controller.signal.aborted) set({ key, response });
            },
            (e) => {
                if (!controller.signal.aborted) set({ key, error: getErrorMessage(e) });
            },
        );
        return () => controller.abort();
    }, [path, key]);
    const response = key === state.key || (retainOnRefresh && path && state.key.startsWith(path + "#"))
        ? state.response : undefined;
    return {
        response,
        data: response?.data,
        error: key === state.key ? state.error : undefined,
        loading: !!path && state.key !== key,
        reload: useCallback(() => bump((n) => n + 1), []),
    };
}
export function useAction() {
    const lock = useRef(false);
    const [busy, set] = useState(false),
        [error, fail] = useState("");
    async function run(fn: () => Promise<void>) {
        if (lock.current) return;
        lock.current = true;
        set(true);
        fail("");
        try {
            await fn();
        } catch (e) {
            fail(getErrorMessage(e));
        } finally {
            lock.current = false;
            set(false);
        }
    }
    return { run, busy, error };
}
export function clearPrivate() {
    try {
        for (const key of Object.keys(sessionStorage))
            if (key.startsWith("gymtracker-")) sessionStorage.removeItem(key);
    } catch {
        /* storage unavailable */
    }
}
export function signOut() {
    clearPrivate();
    window.dispatchEvent(new Event("gymtracker:locked"));
}
