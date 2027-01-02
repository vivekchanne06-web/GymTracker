import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import { owner, identify, lockJournal, reopen, cached, remember, journal, storageError } from "./store.ts";
import type { IExercise } from "../types/exercise.types";

const reads = new Set([
    "/onboarding",
    "/dashboard",
    "/activity/today",
    "/calendar/today",
    "/exercises",
    "/custom-exercises",
    "/workout-plans",
    "/workout-plans/next",
    "/workout-plans/programs",
    "/workout-plans/schedule/current",
    "/workout-plans/schedule/next",
    "/workouts/preview",
    "/ai/recommendations/current",
    "/workout-history",
]);
function cacheKey(c: InternalAxiosRequestConfig) {
    const path = c.url ?? "";
    if (
        c.method !== "get" ||
        !(
            reads.has(path) ||
            /^\/exercises\/[a-z0-9-]+\/previous\?workingOnly=true$/.test(path) ||
            /^\/workout-history\/[a-f0-9]{24}(\/summary)?$/.test(path) ||
            /^\/exercises\/[a-z0-9-]+$/.test(path)
        )
    )
        return;
    const query = new URLSearchParams(c.params).toString();
    if (path === "/exercises" && query) return;
    return path + (query ? "?" + query : "");
}
type Catalog = { data: IExercise[]; pagination: { total: number; totalPages: number; page: number; limit: number } };

async function complete(api: AxiosInstance, user: string, path: string, first: Catalog) {
    const { total, totalPages, limit } = first.pagination;
    const rows = first.data.slice();
    for (let page = 2; page <= totalPages; page++) {
        if (user !== owner) throw Error("Account changed");
        const { data: next } = await api.get<Catalog>(path + "?page=" + page + "&limit=" + limit);
        if (next.pagination.total !== total || next.pagination.page !== page) throw Error("Catalog changed");
        rows.push(...next.data);
    }
    if (owner !== user || rows.length !== total || new Set(rows.map(e => e.slug)).size !== total)
        throw Error("Incomplete exercise catalog");
    return { ...first, data: rows, pagination: { page: 1, limit: total, total, totalPages: total ? 1 : 0 } };
}

async function library(user: string, path: string) {
    const catalog = await cached<{ data: IExercise[] }>(user, "/exercises");
    if (!catalog) return;
    if (path.endsWith("/alternatives")) {
        const e = catalog.value.data.find(x => x.slug === path.split("/")[2]);
        return e && { data: catalog.value.data.filter(x => e.alternatives.includes(x.slug)) };
    }
    if (!path.startsWith("/exercises?")) {
        const data = catalog.value.data.find((e) => path === "/exercises/" + e.slug);
        return data && { data };
    }
    const params = new URLSearchParams(path.split("?")[1]);
    const page = Number(params.get("page") || 1),
        limit = Number(params.get("limit") || 200);
    const filters = Array.from(params);
    const list = catalog.value.data.filter((e) =>
        filters.every(
            ([key, value]) =>
                !value ||
                key === "page" ||
                key === "limit" ||
                (key === "search"
                    ? value.trim().toLowerCase().split(/[\s-]+/).every(term =>
                          [e.name, e.slug, e.equipment, ...(e.aliases ?? [])].some(v => v.toLowerCase().includes(term)))
                    : key === "muscleGroup"
                      ? [...e.primaryMuscles, ...e.secondaryMuscles].some((m) => m === value)
                      : Reflect.get(e, key) === value),
        ),
    );
    return {
        data: list.slice((page - 1) * limit, page * limit),
        pagination: { total: list.length, totalPages: Math.ceil(list.length / limit) },
    };
}

export function attachCache(api: AxiosInstance) {
    api.interceptors.request.use(async (config) => {
        if (owner) config.headers.set("X-Workout-Owner", owner);
        if (
            owner &&
            (config.url?.startsWith("/auth/logout") ||
                (config.url === "/account" && config.method === "delete"))
        ) {
            const count = await journal(owner, (j) => j.queue.length).catch(() => -1);
            if (
                count &&
                !window.confirm(
                    config.url === "/account"
                        ? "Deletion erases unsynced workouts on this device permanently. Cancel to sync and export first. Delete anyway?"
                        : "Workouts may still be saved only on this device. Sync before leaving. Continue?",
                )
            )
                throw Error("Cancelled");
        }
        return config;
    });
    api.interceptors.response.use(
        async (response) => {
            const { config } = response;
            let data = response.data;
            const user = String(config.headers.get("X-Workout-Owner") ?? "");
            if (user && owner !== user) throw Error("Account changed");
            if (config.url === "/auth/session" && !config.signal?.aborted) {
                await identify(data.data.userId, data.data.expiresAt).catch(storageError);
            }
            if (!user) return response;
            if (user !== owner) throw Error("Account changed");
            if (config.method !== "get" && config.url?.startsWith("/activity/"))
                await remember(user, "/activity/today", undefined).catch(storageError);
            if (config.url === "/onboarding/complete" && config.method === "post") {
                // Offline entry needs the completion flag and preferences only.
                await remember(user, "/onboarding", { data: {
                    onboardingCompleted: true, profile: { preferences: data.data.preferences }
                } }).catch(storageError);
            }
            const key = cacheKey(config);
            if ((key === "/exercises" || key === "/custom-exercises") && data.pagination) {
                try {
                    response.data = data = await complete(api, user, key, data);
                } catch (err) {
                    const old = await cached<Catalog>(user, key);
                    if (!old || old.value.data.length !== old.value.pagination?.total) throw err;
                    response.data = { ...old.value, cachedAt: old.at };
                    return response;
                }
            }
            if (key) {
                const value =
                    key === "/onboarding"
                        ? {
                              data: {
                                  onboardingCompleted: data.data.onboardingCompleted,
                                  profile: { preferences: data.data.profile?.preferences },
                              },
                          }
                        : { ...data };
                if (key === "/dashboard") {
                    const d = data.data;
                    value.data = {
                        ...d,
                        profile: {
                            name: d.profile?.name,
                            trainingDaysPerWeek: d.profile?.trainingDaysPerWeek,
                        },
                        bodyComposition: undefined,
                        bodyProgress: undefined,
                    };
                }
                await remember(user, key, value).catch(storageError);
            }
            if (
                config.url === "/auth/logout" ||
                config.url === "/auth/logout-all" ||
                (config.url === "/account" && config.method === "delete")
            )
                await lockJournal(config.url === "/account").catch(() => {
                    storageError();
                    window.alert("Unable to clear private device data. Clear site storage before sharing this browser.");
                });
            if (config.method !== "get" && config.url?.startsWith("/custom-exercises")) {
                const slug = data.data?.slug ?? (config.url.split("/")[2] && "custom-" + config.url.split("/")[2]);
                if (slug) await remember(user, "/exercises/" + slug, undefined).catch(storageError);
                await remember(user, "/custom-exercises", undefined).catch(storageError);
                await remember(user, "/exercises", undefined).catch(storageError);
                void api.get("/exercises").catch(() => {});
            }
            if (
                config.method !== "get" &&
                /^\/(workout-plans|workouts\/skip|profile|ai|custom-exercises)/.test(config.url ?? "")
            ) {
                await remember(user, "/ai/recommendations/current", undefined).catch(storageError);
                if (!config.url?.startsWith("/ai"))
                    await remember(user, "/workouts/preview", undefined).catch(storageError);
            }
            return response;
        },
        async (error) => {
            if (!axios.isAxiosError(error) || !error.config || axios.isCancel(error)) throw error;
            const c = error.config;
            if (error.response?.status === 401) {
                if (!owner) await reopen().catch(() => {});
                await lockJournal().catch(storageError);
                window.dispatchEvent(new Event("gymtracker:locked"));
            }
            if ((error.response && error.response.status < 500) || c.method !== "get") throw error;
            const user = String(c.headers.get("X-Workout-Owner") ?? "");
            let result: unknown;
            if (c.url === "/auth/session" && !user) {
                result = { data: { userId: await reopen(), sessionId: "offline" } };
            } else if (user && owner === user) {
                const key = cacheKey(c);
                const entry = key && (await cached<object>(user, key));
                if (entry) result = { ...entry.value, cachedAt: entry.at };
                else if (c.url?.startsWith("/exercises") && !c.url.startsWith("/exercises?page=")) result = await library(user, c.url === "/exercises" && c.params ? "/exercises?" + new URLSearchParams(c.params) : c.url);
            }
            if (!result) throw error;
            return { config: c, data: result, status: 200, statusText: "Device cache", headers: {} };
        },
    );
}
