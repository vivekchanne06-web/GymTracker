import { expect, it, vi } from "vitest";
import { client, signIn, userId } from "../fixtures/session.fixture.ts";
import "../setup.ts";
import DailyActivity from "../../models/dailyActivity.model.ts";
import Profile from "../../models/profile.model.ts";
import User from "../../models/user.model.ts";
import { reconcile } from "../../routes/activity.routes.ts";
import { getLocalDate } from "../../utils/workoutDate.ts";

const { default: app } = await import("../../app.ts");
const path = "/api/v1/activity";
const date = "2024-03-10";
const day = path + "/manual/" + date;
const history = path + "?end=" + date;

it("replaces one owner day, keeps zero, clears absent measurements and isolates deletion", async () => {
    const a = client(app), b = client(app, await signIn());
    await DailyActivity.init();
    await Profile.updateOne({ userId }, { $set: { "preferences.timezone": "America/New_York" } }, { upsert: true });
    await a.put(day).send({ steps: 500, distanceMeters: 123 }).expect(200);
    await a.put(day).send({ steps: 0, activeMinutes: 12 }).expect(200);
    await a.put(day).send({ steps: 0, activeMinutes: 12 }).expect(200);
    expect(await DailyActivity.countDocuments({ userId })).toBe(1);
    await b.delete(day).expect(200);
    expect((await b.get(history)).body.data.days).toEqual([]);
    expect((await a.get(history)).body.data.days).toEqual([{
        localDate: date, timezone: "America/New_York", source: "manual", steps: 0, activeMinutes: 12,
    }]);
    await b.put(day).send({ steps: 1 }).expect(200);
    await a.delete("/api/account").send({ confirmation: "DELETE" }).expect(200);
    expect(await DailyActivity.countDocuments({ userId })).toBe(0);
    expect((await b.get(history)).body.data.days[0].steps).toBe(1);
    await b.delete(day).expect(200);
    expect(await DailyActivity.countDocuments()).toBe(0);
});

it("rejects invalid dates, forged ownership, source, energy and invalid measurements", async () => {
    const a = client(app);
    for (const body of [{}, { userId }, { source: "google" }, { activityEnergyKcal: 3 },
        { steps: "42" }, { steps: -1 }, { steps: null }, { distanceMeters: 1.2 }, { activeMinutes: 1441 }])
        await a.put(day).send(body).expect(400);
    for (const d of ["2023-02-29", "2999-01-01"])
        await a.put(path + "/manual/" + d).send({ steps: 1 }).expect(400);
    await a.get(path + "/callback?code=synthetic").expect(404);
    await a.post(path + "/sync").send({}).expect(404);
});

it("keeps optional goals private and makes no external request", async () => {
    const a = client(app);
    const fetch = vi.spyOn(globalThis, "fetch");
    try {
        await a.put(path + "/goals").send({ steps: 0 }).expect(400);
        await a.put(path + "/goals").send({ steps: 3000 }).expect(200);
        await a.put(day).send({ steps: 123 }).expect(200);
        expect((await a.get(path + "/today")).body.data.goals).toEqual({ steps: 3000 });
        expect(await User.findById(userId).lean()).not.toHaveProperty("activityGoals");
        expect((await a.get("/api/users/me").expect(200)).body.data).not.toHaveProperty("activityGoals");
        await a.put(path + "/goals").send({}).expect(200);
        expect((await a.get(history)).body.data.goals).toEqual({});
        expect(fetch).not.toHaveBeenCalled();
    } finally { fetch.mockRestore(); }
});

it("limits activity writes per owner", async () => {
    const a = client(app, await signIn());
    for (let i = 0; i < 30; i++) await a.delete(day).expect(200);
    await a.delete(day).expect(429);
    await a.get(history).expect(200);
});

it("uses civil dates across DST and never adds synthetic provider totals to corrections", () => {
    expect(getLocalDate("America/New_York", new Date("2024-03-11T03:59Z"))).toBe(date);
    expect(getLocalDate("America/New_York", new Date("2024-03-11T04:00Z"))).toBe("2024-03-11");
    const manual = { source: "manual", localDate: date, steps: 0 };
    const imported = { source: "provider", localDate: date, steps: 500 };
    expect(reconcile([manual, imported])).toEqual([manual]);
    expect(reconcile([imported, manual])).toEqual([manual]);
});
