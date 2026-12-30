import { openDB, type DBSchema } from "idb";
import type { IWorkoutSession as Workout } from "../types/workoutSession.types";

export type Operation = {
    owner: string;
    workout: string;
    id: string;
    at: number;
    plan?: string;
    path: string;
    method: string;
    data: object;
    version?: number;
    attempts: number;
    next: number;
    error?: string;
    blocked?: "Conflict" | "Failed";
};
export type Journal = {
    active?: Workout | null;
    pending: Record<string, Workout>;
    queue: Operation[];
    last?: number;
    drafts?: Record<string, string>;
};
type Lease = { owner: string; until: number };
type Entry = { owner: string; key: string; at: number; value: unknown };
interface Schema extends DBSchema {
    context: { key: string; value: Lease };
    journal: { key: string; value: Journal };
    cache: { key: [string, string]; value: Entry; indexes: { owner: string } };
}

export function openJournal(name = "gymtracker-v2") {
    const opened = openDB<Schema>(name, 2, {
        upgrade(db, old) {
            if (old < 1) {
                db.createObjectStore("context");
                db.createObjectStore("journal");
            }
            if (old < 2)
                db.createObjectStore("cache", { keyPath: ["owner", "key"] }).createIndex("owner", "owner");
        },
        blocking() {
            void opened.then((db) => db.close());
        },
    });
    return opened;
}
let connection: ReturnType<typeof openJournal> | undefined;
export let onlineOnly = false;
export async function database() {
    try {
        return await (connection ??= openJournal());
    } catch (error) {
        onlineOnly = true;
        throw error;
    }
}
export let owner = "";
let until = 0;
export const changed = () => window.dispatchEvent(new Event("journal"));
export let warning = "";
export function storageError() {
    warning = onlineOnly
        ? "Online only · browser storage unavailable"
        : "Device storage unavailable or full. Check your last save before closing.";
    changed();
}
const channel =
    typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("gymtracker-v2")
        : null;
if (channel)
    channel.onmessage = (e) => {
        if (owner && e.data !== owner) {
            drafts = {};
            owner = "";
            window.dispatchEvent(new Event("gymtracker:locked"));
        } else changed();
    };

export async function identify(user: string, expiresAt: string) {
    if (owner && user !== owner) throw Error("Account changed");
    owner = user;
    until = Math.min(Date.parse(expiresAt), Date.now() + 86400000);
    const db = await database();
    const tx = db.transaction(["context", "cache"], "readwrite");
    const old = await tx.objectStore("context").get("current");
    if (old && old.owner !== user) {
        const cache = tx.objectStore("cache");
        for (const key of await cache.index("owner").getAllKeys(old.owner)) await cache.delete(key);
    }
    await tx.objectStore("context").put({ owner: user, until }, "current");
    await tx.done;
    channel?.postMessage(user);
}
export async function lockJournal(erase = false) {
    drafts = {};
    const user = owner;
    owner = "";
    if (!user) return;
    channel?.postMessage("");
    const tx = (await database()).transaction(["context", "cache", "journal"], "readwrite");
    if (erase) await tx.objectStore("journal").delete(user);
    const account = tx.objectStore("context");
    if ((await account.get("current"))?.owner === user) await account.delete("current");
    const cache = tx.objectStore("cache");
    for (const key of await cache.index("owner").getAllKeys(user)) await cache.delete(key);
    await tx.done;
}
export async function reopen() {
    const lease = await (await database()).get("context", "current");
    if (!lease || !(lease.until > Date.now()) || (owner && owner !== lease.owner))
        throw Error("Sign in again");
    owner = lease.owner;
    until = lease.until;
    return owner;
}
export function expired() {
    return !!owner && !(until > Date.now());
}

// No network awaits inside a transaction. The same read/write lock serializes
// revision checks, local snapshots and outbox writes across browser tabs.
export async function journal<T>(user: string, fn: (j: Journal) => T, write = false) {
    const tx = (await database()).transaction(["context", "journal"], write ? "readwrite" : "readonly");
    const lease = await tx.objectStore("context").get("current");
    if (!user || owner !== user || lease?.owner !== user || !(lease.until > Date.now()))
        throw Error("Sign in again");
    const records = tx.objectStore("journal");
    const row: Journal = (await records.get(user)) ?? { queue: [], pending: {} };
    const result = fn(row);
    if (write) {
        try {
            await records.put!(row, user);
        } catch (error) {
            await tx.done.catch(() => {});
            storageError();
            throw error;
        }
    }
    await tx.done.catch((error) => {
        storageError();
        throw error;
    });
    if (write) {
        changed();
        channel?.postMessage(user);
    }
    return result;
}

export async function cached<T>(user: string, key: string) {
    const db = await database();
    const entry = await db.get("cache", [user, key]);
    if (entry && owner === user && !expired() && (await db.get("context", "current"))?.owner === user)
        return { at: entry.at, value: entry.value as T };
}
export async function remember(user: string, key: string, value: unknown) {
    const tx = (await database()).transaction(["context", "cache"], "readwrite");
    if (user !== owner || (await tx.objectStore("context").get("current"))?.owner !== user) return;
    const cache = tx.objectStore("cache");
    if (value === undefined) await cache.delete([user, key]);
    else await cache.put({ owner: user, key, value, at: Date.now() });
    if (key.startsWith("/workout-history/") || key.startsWith("/exercises/") || key.includes("?")) {
        const keys = await cache.index("owner").getAllKeys(user);
        const optional = keys.filter(
            ([, k]) => k.startsWith("/workout-history/") || k.startsWith("/exercises/") || k.includes("?"),
        );
        if (optional.length > 40) {
            const rows = await Promise.all(optional.map((k) => cache.get(k)));
            for (const row of rows.sort((a, b) => b!.at - a!.at).slice(40))
                await cache.delete([user, row!.key]);
        }
    }
    await tx.done;
}

let drafts: Record<string, string> = {};
export function restoreDrafts(values: Journal["drafts"]) {
    drafts = values ?? {};
}
export function readDraft(key: string) {
    return drafts[key] ?? sessionStorage.getItem(key);
}
export function saveDraft(id: string, key: string, value: string | null, revision?: number) {
    if (onlineOnly) return;
    if (value === null) delete drafts[key];
    else drafts[key] = value;
    void journal(
        owner,
        (j) => {
            if (j.active?._id !== id || (revision != null && revision !== j.active.__v)) return;
            j.drafts ??= {};
            if (value === null) delete j.drafts[key];
            else j.drafts[key] = value;
        },
        true,
    ).catch(storageError);
}
