import "../setup.ts";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { client, userId } from "../fixtures/session.fixture.ts";
import app from "../../app.ts";
import { adult, emailAllowed, birthLimit } from "../../config/testers.ts";
import User from "../../models/user.model.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import Profile from "../../models/profile.model.ts";

beforeEach(async () => {
    await User.updateOne({ _id: userId }, { testerNotice: "india-public-v1" });
    vi.stubEnv("REGISTRATION_MODE", "invite");
    vi.stubEnv("APPROVED_NOTICE", "india-public-v1");
    vi.stubEnv("TESTER_EMAILS", userId + "@example.org");
});
afterEach(() => { vi.unstubAllEnvs(); });

it("uses Indian midnight and a conservative leap-day cutoff", () => {
    expect(birthLimit(new Date("2026-02-28T18:29:59Z"))).toBe("2008-02-28");
    expect(adult("2008-02-29", new Date("2026-02-28T18:29:59Z"))).toBe(false);
    expect(adult("2008-02-29", new Date("2026-02-28T18:30:00Z"))).toBe(true);
    expect(birthLimit(new Date("2024-02-29T00:00:00Z"))).toBe("2006-02-28");
    for (const value of [null, "", "2007-02-29", "2012-02-15T00:00:00Z", "0001-01-01"])
        expect(adult(value)).toBe(false);
});

it("rejects wildcard invitations and removed sessions", async () => {
    const a = client(app);
    await a.get("/api/v1/auth/session").expect(200);
    vi.stubEnv("TESTER_EMAILS", "*");
    expect(emailAllowed("*")).toBe(false);
    await a.get("/api/v1/auth/session").expect(401);
    vi.stubEnv("TESTER_EMAILS", "");
    expect(emailAllowed("")).toBe(false);
});

it("blocks incomplete and underage training, including aliases and corrections", async () => {
    const a = client(app);
    const about = { name: "Beta", dateOfBirth: "2012-02-15", height: 170, fitnessGoals: [FitnessGoal.STRENGTH] };
    await a.get("/api/dashboard").expect(403);
    await a.patch("/api/v1/onboarding").send(about).expect(403);
    expect(await Profile.countDocuments()).toBe(0);
    await Profile.create({ userId, ...about, onboardingCompleted: true });
    await a.post("/api/onboarding/complete").send({}).expect(403);
    await a.get("/api/v1/ai/coach").expect(403);
    await a.get("/api/account/export/profile").expect(200);
    expect((await a.get("/api/onboarding")).body.data.onboardingCompleted).toBe(false);
    await a.patch("/api/onboarding").send({ ...about, dateOfBirth: "1990-01-01" }).expect(200);
    await a.post("/api/onboarding/complete").send({}).expect(200);
    await a.patch("/api/v1/profile").send(about).expect(400);
    await a.put("/api/profile").send(about).expect(400);
    await a.get("/api/v1/exercises").expect(200);
});

it("keeps teen access pending and supports a journal without height or goals", async () => {
    vi.stubEnv("REGISTRATION_MODE", "public");
    vi.stubEnv("TESTER_EMAILS", undefined);
    const api = client(app);
    const year = Number(birthLimit().slice(0,4));
    for (const offset of [1, 2]) {
        await api.patch("/api/onboarding").send({name:"Teen", dateOfBirth: String(year + offset) + "-01-01"}).expect(403);
    }
    const minimal = { name: "Adult", dateOfBirth: birthLimit() };
    await api.patch("/api/onboarding").send(minimal).expect(200);
    await api.post("/api/onboarding/complete").send({}).expect(200);
    await api.get("/api/dashboard").expect(200);
    await api.put("/api/profile").send({...minimal, height:171, fitnessGoals:[FitnessGoal.STRENGTH]}).expect(200);
    await api.put("/api/profile").send(minimal).expect(200);
    expect((await Profile.findOne({userId}).orFail()).height).toBe(171);
    await api.put("/api/profile").send({...minimal, height:null, fitnessGoals:[]}).expect(200);
    const profile = await Profile.findOne({userId}).orFail();
    expect(profile.height).toBeUndefined();
    expect(profile.fitnessGoals).toEqual([]);
    await api.patch("/api/profile").send({height:0}).expect(400);
    await api.patch("/api/profile").send({dateOfBirth:String(year+1)+"-01-01"}).expect(400);
    vi.stubEnv("REGISTRATION_MODE", "closed");
    await api.get("/api/v1/auth/session").expect(401);
});

it("requires renewed agreement when a returning account has the previous notice", async () => {
    await User.updateOne({_id:userId}, {testerNotice:"india-test-v1"});
    await client(app).get("/api/v1/auth/session").expect(401);
});

it("fails closed in production without explicit release settings or with an unknown mode", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REGISTRATION_MODE", undefined);
    vi.stubEnv("APPROVED_NOTICE", undefined);
    vi.stubEnv("TESTER_EMAILS", undefined);
    expect(emailAllowed("member@example.org")).toBe(false);
    vi.stubEnv("REGISTRATION_MODE", "public");
    expect(emailAllowed("member@example.org")).toBe(false);
    vi.stubEnv("APPROVED_NOTICE", "india-public-v1");
    expect(emailAllowed("member@example.org")).toBe(true);
    vi.stubEnv("REGISTRATION_MODE", "unknown");
    expect(emailAllowed("member@example.org")).toBe(false);
});
