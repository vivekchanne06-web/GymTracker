import "fake-indexeddb/auto";
import { openDB } from "idb";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    openJournal,
    identify,
    lockJournal,
    reopen,
    journal,
    remember,
    cached,
    database,
} from "../src/offline/store.ts";
import { begin, edit, recover } from "../src/offline/workout.ts";

globalThis.window = new EventTarget();
const expiry = () => new Date(Date.now() + 3600000).toISOString();

test("upgrade preserves a queued journal and adds the owner cache index", async () => {
    const old = await openDB("upgrade", 1, {
        upgrade(db) {
            db.createObjectStore("context");
            db.createObjectStore("journal");
        },
    });
    await old.put("journal", { queue: [{ id: "unchanged" }] }, "alice");
    old.close();
    const db = await openJournal("upgrade");
    assert.equal((await db.get("journal", "alice")).queue[0].id, "unchanged");
    assert.equal(db.transaction("cache").store.index("owner").keyPath, "owner");
    db.close();
});

test("offline edits, concurrent writers, recovery, atomic write failure and account isolation", async () => {
    await assert.rejects(reopen);
    await identify("alice", expiry());
    await remember("alice", "/activity/today", { data: { days: [{ source: "manual", steps: 0 }] } });
    assert.equal((await cached("alice", "/activity/today")).value.data.days[0].steps, 0);
    const w = await begin("freestyle");
    await remember("alice", "/exercises", {
        data: [{ name: "Plank", slug: "plank", trackingType: "Duration" }],
    });
    const add = () => edit(w, "exercises", { exerciseSlug: "plank", sets: 2 }, "POST");
    const results = await Promise.allSettled([add(), add()]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const offline = () => Promise.reject(Error("offline"));
    const active = await recover(offline);
    assert.equal(active.exercises.length, 1);
    await assert.rejects(edit(active, "exercises/0/sets/1", { completed: true }, "PATCH"), /seconds/);
    const recorded = await edit(
        active,
        "exercises/0/sets/1",
        { durationSeconds: 30, completed: true },
        "PATCH",
    );
    const db = await database();
    const before = await db.get("journal", "alice");
    await assert.rejects(
        journal(
            "alice",
            (j) => {
                j.active = null;
                j.queue.push(() => {});
            },
            true,
        ),
    );
    assert.deepEqual(await db.get("journal", "alice"), before);
    const completed = await edit(recorded, "finish", { notes: "done" }, "PATCH");
    assert.equal(completed.status, "Completed");
    assert.equal(await recover(offline), null);
    await lockJournal();
    await assert.rejects(reopen);
    await identify("bob", expiry());
    assert.equal(await cached("alice", "/activity/today"), undefined);
    assert.equal(await cached("bob", "/activity/today"), undefined);
    await assert.rejects(journal("alice", (j) => j));
    assert.equal(await cached("alice", "/exercises"), undefined);
    assert.equal(await journal("bob", (j) => j.queue.length), 0);
    await lockJournal();
    await identify("alice", expiry());
    const row = await journal("alice", (j) => j);
    assert.equal(row.pending[w._id].exercises[0].sets[0].durationSeconds, 30);
    assert.deepEqual(
        row.queue.map((o) => o.version),
        [undefined, 0, 1, 2],
    );
    assert.equal(new Set(row.queue.map((o) => o.id)).size, 4);
    await identify("alice", new Date(0).toISOString());
    await assert.rejects(reopen);
    await assert.rejects(journal("alice", (j) => j));
});

test("confirmed erasure removes only the deleted journal and cache", async () => {
    await lockJournal();
    await identify("keep", expiry());
    await journal("keep", j => { j.last = 42 }, true);
    await lockJournal();
    await identify("delete", expiry());
    await journal("delete", j => { j.last = 99 }, true);
    await remember("delete", "/dashboard", { private: true });
    await lockJournal(true);
    const db = await database();
    assert.equal(await db.get("journal", "delete"), undefined);
    assert.equal(await db.get("cache", ["delete", "/dashboard"]), undefined);
    assert.equal((await db.get("journal", "keep")).last, 42);
    await assert.rejects(reopen);
});

test("catalog refresh is complete, atomic and owner scoped across a failed second page", async () => {
    const { default: axios, AxiosError } = await import("axios");
    const { attachCache } = await import("../src/offline/cache.ts");
    await identify("catalog-owner", expiry());
    let offline = false, failSecond = false;
    const rows = Array.from({ length: 289 }, (_, i) => ({
        name: "Movement " + i, slug: "move-" + i, equipment: "Smith Machine",
        primaryMuscles: ["Quads"], secondaryMuscles: [], aliases: i === 288 ? ["rdl"] : [],
        alternatives: ["move-288"]
    }));
    const api = axios.create({ adapter: async config => {
        const page = config.url.includes("page=2") ? 2 : 1;
        if (offline || (failSecond && page === 2)) throw new AxiosError("network", "ERR_NETWORK", config);
        return { config, status: 200, headers: {}, data: {
            data: rows.slice((page - 1) * 200, page * 200),
            pagination: { page, limit: 200, total: rows.length, totalPages: 2 }
        }};
    }});
    attachCache(api);
    assert.equal((await api.get("/exercises")).data.data.length, 289);
    failSecond = true;
    rows[0].name = "should not leak through";
    assert.equal((await api.get("/exercises")).data.data[0].name, "Movement 0");
    offline = true;
    assert.equal((await api.get("/exercises?search=smith+rdl&muscleGroup=Quads")).data.data[0].slug, "move-288");
    assert.equal((await api.get("/exercises/move-0/alternatives")).data.data[0].slug, "move-288");
    await lockJournal();
    await identify("other-owner", expiry());
    await assert.rejects(api.get("/exercises"));
    await lockJournal();
});
