import { describe, expect, it } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import "../setup.ts";
import { client, deviceCookie, origin, signIn, userId } from "../fixtures/session.fixture.ts";
import app from "../../app.ts";
import User from "../../models/user.model.ts";
import Profile from "../../models/profile.model.ts";
import { UserStatus } from "../../types/user.types.ts";
import { AI_CONSENT_VERSION } from "../../services/ai/consent.policy.ts";
import { grantAIConsent, requireAIConsent, revokeAIConsent } from "../../services/ai/consent.service.ts";

const path = "/api/v1/ai/consent";
const grant = (expectedRevision = 0, disclosureVersion = AI_CONSENT_VERSION) => ({
    accepted: true, disclosureVersion, expectedRevision,
});

describe("AI consent authenticated routes and account lifecycle", () => {
    it("defaults to disabled even with AI split preference; rejects consent spoofing and missing explicit acceptance", async () => {
        const a = client(app);
        const fresh = await a.get(path).expect(200);
        expect(fresh.headers["cache-control"]).toBe("no-store");
        expect(fresh.body.data).toMatchObject({
            disclosure: { version: AI_CONSENT_VERSION, provider: "Groq", model: "openai/gpt-oss-120b" },
            state: { status: "not-granted", enabled: false, revision: 0, acceptedVersion: null },
        });
        expect(await Profile.findOne({ userId })).toBeNull();
        await a.patch("/api/preferences").send({ preferAiSplit: true }).expect(200);
        await a.patch("/api/profile").send({
            trainingExperience: "Intermediate", aiRecommendationConsent: { disclosureVersion: AI_CONSENT_VERSION, revision: 1 },
        }).expect(200);
        expect((await a.get(path)).body.data.state.enabled).toBe(false);
        await expect(requireAIConsent(String(userId))).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        for (const bad of [{ accepted: true }, { ...grant(), accepted: "true" }, { ...grant(), accepted: false }, { ...grant(), userId: String(new Types.ObjectId()) }]) {
            const result = await a.put(path).send(bad).expect(400);
            expect(result.body.code).toBe("INVALID_INPUT");
        }
        await a.put(path).send(grant(0, "old-v1")).expect(409);
        await a.get(path + "?userId=someone-else").expect(400);
        await a.delete(path).send({ userId: "someone-else" }).expect(400);
        expect((await a.get(path)).body.data.state.revision).toBe(0);
        await request(app).get(path).expect(401);
        await request(app).put(path).set("Origin", origin).send(grant()).expect(401);
        const cookie = await deviceCookie(userId);
        await request(app).put(path).set("Cookie", cookie).set("Origin", "https://untrusted.example").send(grant()).expect(403);
    });

    it("grants across devices, remains private to the owner, revokes, and prevents stale re-enablement", async () => {
        const a = client(app);
        const secondDevice = client(app, await deviceCookie(userId));
        const other = client(app, await signIn());
        const initial = await a.put(path).send(grant()).expect(200);
        const accepted = initial.body.data.state;
        expect(accepted).toMatchObject({ status: "granted", enabled: true, revision: 1, acceptedVersion: AI_CONSENT_VERSION, revokedAt: null });
        expect(typeof accepted.grantedAt).toBe("string");
        expect((await secondDevice.get(path)).body.data.state).toEqual(accepted);
        expect((await other.get(path)).body.data.state).toMatchObject({ enabled: false, revision: 0 });
        expect((await a.put(path).send(grant(1))).body.data.state).toEqual(accepted);
        expect((await a.get("/api/users/me")).body.data).not.toHaveProperty("aiRecommendationConsent");

        const exported = await a.get("/api/account/export/profile").expect(200);
        expect(exported.body.data.entries[0].account.aiRecommendationConsent).toEqual({
            revision: 1, disclosureVersion: AI_CONSENT_VERSION, grantedAt: accepted.grantedAt, revokedAt: null,
        });
        expect((await other.get("/api/account/export/profile")).body.data.entries[0].account).not.toHaveProperty("aiRecommendationConsent");

        const ticket = await requireAIConsent(String(userId));
        const revoked = await secondDevice.delete(path).expect(200);
        expect(revoked.body.data.state).toMatchObject({ status: "revoked", enabled: false, revision: 2, acceptedVersion: AI_CONSENT_VERSION, grantedAt: accepted.grantedAt, revokedAt: expect.any(String) });
        await expect(requireAIConsent(String(userId), ticket)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        await a.put(path).send(grant(1)).expect(409);
        const regranted = await a.put(path).send(grant(2)).expect(200);
        expect(regranted.body.data.state).toMatchObject({ enabled: true, revision: 3 });
        await expect(requireAIConsent(String(userId), ticket)).rejects.toMatchObject({ code: "STATE_CHANGED" });
        expect((await requireAIConsent(String(userId))).revision).toBe(3);
    });

    it("requires a new grant after a disclosure version change and preserves withdrawal without a prior grant", async () => {
        const a = client(app);
        await a.delete(path).expect(200);
        expect((await a.get(path)).body.data.state).toMatchObject({ enabled: false, revision: 1, status: "revoked", acceptedVersion: null, grantedAt: null });
        await a.put(path).send(grant()).expect(409);
        await a.delete(path).expect(200);
        expect((await a.get(path)).body.data.state.revision).toBe(2);
        await a.put(path).send(grant(2)).expect(200);
        await User.updateOne({ _id: userId }, { $set: { "aiRecommendationConsent.disclosureVersion": "old-v1" } });
        expect((await a.get(path)).body.data.state).toMatchObject({ enabled: false, status: "renewal-required", revision: 3, acceptedVersion: "old-v1" });
        await expect(requireAIConsent(String(userId))).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        await a.put(path).send(grant(3, "old-v1")).expect(409);
        await a.put(path).send(grant(3)).expect(200);
        expect((await a.get(path)).body.data.state).toMatchObject({ enabled: true, revision: 4, acceptedVersion: AI_CONSENT_VERSION });
    });

    it("uses an atomic CAS when a grant and revoke race", async () => {
        const owner = String(userId);
        const [accepted, disabled] = await Promise.allSettled([grantAIConsent(owner, grant()), revokeAIConsent(owner)]);
        expect(disabled.status).toBe("fulfilled");
        if (accepted.status === "rejected") expect(accepted.reason).toMatchObject({ code: "STATE_CHANGED" });
        const state = (await client(app).get(path).expect(200)).body.data.state;
        expect(state).toMatchObject({ enabled: false, status: "revoked" });
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
        await client(app).put(path).send(grant()).expect(409);
    });

    it("blocks suspended/deleting accounts and removes the record on confirmed account deletion", async () => {
        const a = client(app);
        const owner = String(userId);
        await a.put(path).send(grant()).expect(200);
        await User.updateOne({ _id: userId }, { $set: { status: UserStatus.SUSPENDED } });
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        await expect(grantAIConsent(owner, grant(1))).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        await a.get(path).expect(401);
        await User.updateOne({ _id: userId }, { $set: { status: UserStatus.PENDING_DELETION } });
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        await expect(revokeAIConsent(owner)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
        // Restore the synthetic fixture solely to exercise the real confirmed deletion API.
        await User.updateOne({ _id: userId }, { $set: { status: UserStatus.ACTIVE } });
        await client(app, await deviceCookie(userId)).delete("/api/account").send({ confirmation: "DELETE" }).expect(200);
        expect(await User.findById(userId).select("+aiRecommendationConsent")).toBeNull();
        await expect(requireAIConsent(owner)).rejects.toMatchObject({ code: "ACCOUNT_UNAVAILABLE" });
    });
});
