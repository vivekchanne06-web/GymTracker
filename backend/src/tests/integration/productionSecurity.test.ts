import express from "express";
import { resumePendingDeletions } from "../../services/authUser.service.ts";
import User from "../../models/user.model.ts";
import { UserStatus } from "../../types/user.types.ts";
import "../setup.ts";
import { expect, it, vi } from "vitest";
import { Types } from "mongoose";
import request from "supertest";
import { client, origin, signIn, userId } from "../fixtures/session.fixture.ts";
import app from "../../app.ts";
import AuthSession from "../../models/authSession.model.ts";
import Activity from "../../models/dailyActivity.model.ts";
import { Entry } from "../../services/coach/storage.ts";
import { configureProductionTransport, productionDatabase, productionProxy } from "../../config/production.ts";
import { SESSION_CONFIG } from "../../config/session.ts";

it("expires idle sessions even before absolute expiry", async () => {
    await AuthSession.updateMany({ userId }, { lastSeenAt: new Date(Date.now() - SESSION_CONFIG.idle - 1) });
    await client(app).get("/api/v1/auth/session").expect(401);
});

it("rejects unexpected fields, unsafe keys, malformed input and untrusted writes", async () => {
    const a = client(app);
    await request(app).get("/api/profile").expect(401);
    for (const body of [{ name: "A", role: "admin" }, { name: "A", extra: true },
        { name: { $ne: null } }, JSON.parse('{"nested":{"__proto__":{}}}')])
        await a.patch("/api/profile").send(body).expect(400);
    await a.patch("/api/profile").type("json").send("{").expect(400);
    await a.patch("/api/profile").send({ name: "a".repeat(103000) }).expect(413);
    const denied = await a.patch("/api/profile").set("Origin", "https://invalid.example").send({ name: "A" }).expect(403);
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
    const page = await a.get("/api/profile").expect(200);
    expect(page.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(page.headers["x-content-type-options"]).toBe("nosniff");
    expect(page.headers["x-request-id"]).not.toBe(denied.headers["x-request-id"]);
    expect(page.body.data).toBeNull();
});

it("exports only the owner’s activity, goals and completed Coach results", async () => {
    const other = new Types.ObjectId();
    const a = client(app), b = client(app, await signIn(other));
    for (const [who, steps] of [[userId, 100], [other, 200]] as const) {
        await Activity.create({ userId: who, steps, timezone: "UTC", localDate: "2025-01-01", source: "manual" });
        await Entry.create({ userId: who, key: String(who), expires: new Date(Date.now()+60000), result: { steps } });
    }
    await a.put("/api/activity/goals").send({ steps: 300 }).expect(200);
    const root = "/api/account/export/";
    expect((await a.get(root + "profile")).body.data.entries[0].account.activityGoals.steps).toBe(300);
    for (const section of ["activity","coach"]) {
        for (const [agent, expected] of [[a,100],[b,200]] as const) {
            const r = await agent.get(root + section).expect(200);
            expect(r.headers["cache-control"]).toBe("no-store");
            expect(r.body.data.entries).toHaveLength(1);
            const row = r.body.data.entries[0];
            expect(row.steps ?? row.result.steps).toBe(expected);
            expect(row).not.toHaveProperty("key");
        }
    }
    await a.get(root + "activity").query({ userId: other }).expect(400);
    await a.get(root + "authsessions").expect(400);
});

it("shares owner export limits across route aliases and isolates other owners", async () => {
    const a = client(app, await signIn());
    for (let n = 0; n < 60; n++) await a.get("/api/account/export/activity").expect(200);
    await a.get("/api/v1/account/export/activity").expect(429);
    await client(app).get("/api/account/export/activity").expect(200);
});

it("admits one deletion and denies stale sync after the account is gone", async () => {
    const a = client(app);
    const remove = () => a.delete("/api/account").send({ confirmation: "DELETE" });
    const statuses = (await Promise.all([remove(), remove()])).map(r => r.status).sort();
    expect(statuses[0]).toBe(200);
    expect([401,403,409]).toContain(statuses[1]);
    await a.post("/api/workouts/start").set("Origin", origin).send({ sync: { owner: String(userId) } }).expect(401);
    expect(await AuthSession.countDocuments({ userId })).toBe(0);
});

it("refuses non-SRV connections, TLS overrides and unspecified ingress", () => {
    expect(() => productionDatabase(new URL("mongodb://localhost/gymtracker_v2_dev"))).toThrow();
    expect(() => productionDatabase(new URL("mongodb+srv://a:b@example.org/gymtracker_v2_prod?tls=false"))).toThrow();
    vi.stubEnv("GOOGLE_CLIENT_ID", "fixture");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "fixture");
    vi.stubEnv("FRONTEND_URL", "https://fitness.example");
    vi.stubEnv("FRONTEND_ORIGINS", "https://fitness.example");
    vi.stubEnv("GOOGLE_CALLBACK_URL", "https://fitness.example/api/v1/auth/google/callback");
    vi.stubEnv("SERVE_FRONTEND", "true");
    vi.stubEnv("RENDER_EXTERNAL_URL", undefined);
    vi.stubEnv("TRUSTED_PROXY_IP", "");
    try {
        expect(productionProxy).toThrow();
        vi.stubEnv("TRUSTED_PROXY_IP", "192.0.2.1");
        expect(productionProxy()).toBe("192.0.2.1");
        expect(productionDatabase(new URL("mongodb+srv://a:b@example.org/gymtracker_v2_prod"))).toBe("gymtracker_v2_prod");
        vi.stubEnv("FRONTEND_ORIGINS", "https://other.example");
        expect(productionProxy).toThrow();
    } finally { vi.unstubAllEnvs(); }
});

it("serves user text as JSON and refuses unknown workout properties", async () => {
    const a = client(app);
    const name = "<b>Sample</b>";
    const response = await a.patch("/api/profile").send({ name }).expect(200);
    expect(response.type).toBe("application/json");
    expect(response.body.data.name).toBe(name);
    await a.post("/api/workouts/start").send({ unrecognized: true }).expect(400);
});

it("limits Render forwarding to one hop and rejects ambiguous transport", async () => {
    const url = "https://fitness.onrender.com";
    try {
        vi.stubEnv("RENDER", "true");
        vi.stubEnv("RENDER_EXTERNAL_URL", url);
        vi.stubEnv("RENDER_SERVICE_TYPE", "web");
        vi.stubEnv("TRUSTED_PROXY_IP", undefined);
        vi.stubEnv("SERVE_FRONTEND", "true");
        vi.stubEnv("GOOGLE_CLIENT_ID", "fixture");
        vi.stubEnv("GOOGLE_CLIENT_SECRET", "fixture");
        vi.stubEnv("FRONTEND_URL", url);
        vi.stubEnv("FRONTEND_ORIGINS", url);
        vi.stubEnv("GOOGLE_CALLBACK_URL", url + "/api/v1/auth/google/callback");
        const server = express();
        configureProductionTransport(server);
        server.get("/", (req, res) => res.json({ ip: req.ip }));
        server.get("/ready", (_req, res) => res.sendStatus(200));
        await request(server).get("/ready").expect(200);
        await request(server).post("/ready").expect(403);
        await request(server).get("/").expect(403);
        for (const proto of ["http", "https, http", "http, https"])
            await request(server).get("/").set("X-Forwarded-Proto", proto).expect(403);
        await request(server).get("/").set("X-Forwarded-Proto", "https")
            .set("X-Forwarded-For", "192.0.2.1, 203.0.113.7").expect(200, { ip: "203.0.113.7" });
        for (const key of ["RENDER", "RENDER_EXTERNAL_URL", "RENDER_SERVICE_TYPE"]) {
            const value = process.env[key];
            vi.stubEnv(key, undefined);
            expect(productionProxy).toThrow();
            vi.stubEnv(key, value);
        }
        vi.stubEnv("TRUSTED_PROXY_IP", "true");
        expect(productionProxy).toThrow();
        vi.stubEnv("TRUSTED_PROXY_IP", "");
        vi.stubEnv("RENDER_EXTERNAL_URL", "https://other.onrender.com");
        expect(productionProxy).toThrow();
    } finally { vi.unstubAllEnvs(); }
});

it("finishes an interrupted deletion without a further login and preserves active accounts", async () => {
    const other = await signIn();
    await User.updateOne({_id:userId}, {status:UserStatus.PENDING_DELETION});
    await resumePendingDeletions();
    await resumePendingDeletions();
    expect(await User.exists({_id:userId})).toBeNull();
    expect(await AuthSession.countDocuments({userId})).toBe(0);
    await client(app,other).get("/api/v1/auth/session").expect(200);
});
