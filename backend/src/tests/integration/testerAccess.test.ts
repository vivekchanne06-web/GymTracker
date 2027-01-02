import "../setup.ts";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { client, userId } from "../fixtures/session.fixture.ts";
import app from "../../app.ts";
import { adult, invited, birthLimit } from "../../config/testers.ts";
import { productionDatabase } from "../../config/production.ts";
import User from "../../models/user.model.ts";
import { FitnessGoal } from "../../types/profile.types.ts";
import Profile from "../../models/profile.model.ts";

beforeEach(async () => {
    await User.updateOne({ _id: userId }, { testerNotice: "india-test-v1" });
    vi.stubEnv("APPROVED_NOTICE", "india-test-v1");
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

it("rejects the development database, wildcard invitations and removed sessions", async () => {
    expect(productionDatabase(new URL("mongodb+srv://a:b@example.org/gymtracker_v2_prod"))).toBe("gymtracker_v2_prod");
    expect(() => productionDatabase(new URL("mongodb+srv://a:b@example.org/gymtracker_v2_dev"))).toThrow();
    const a = client(app);
    await a.get("/api/v1/auth/session").expect(200);
    vi.stubEnv("TESTER_EMAILS", "*");
    expect(invited("*")).toBe(false);
    await a.get("/api/v1/auth/session").expect(401);
    vi.stubEnv("TESTER_EMAILS", "");
    expect(invited("")).toBe(false);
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
