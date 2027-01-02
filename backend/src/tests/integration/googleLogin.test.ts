import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { CertificateFormat } from "google-auth-library/build/src/auth/oauth2client.js";
import request from "supertest";
import "../setup.ts";
import app from "../../app.ts";
import User from "../../models/user.model.ts";
import AuthSession from "../../models/authSession.model.ts";
import OAuthTransaction from "../../models/oauthTransaction.model.ts";
import { generateCodeChallenge, hashToken } from "../../utils/oauthSecurity.ts";
import { SESSION_CONFIG } from "../../config/session.ts";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const login = "/api/v1/auth/google";
const callback = login + "/callback";
const failed = "http://localhost:5173/login?error=authentication_failed";

beforeEach(() => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "local-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "local-secret");
    vi.stubEnv("GOOGLE_CALLBACK_URL", "http://localhost:3000" + callback);
    vi.stubEnv("FRONTEND_URL", "http://localhost:5173");
    vi.spyOn(OAuth2Client.prototype, "getFederatedSignonCertsAsync").mockResolvedValue({
        format: CertificateFormat.PEM,
        certs: { local: publicKey.export({ format: "pem", type: "spki" }).toString() }
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
});

const declaration = { age: "adult", resident: "yes", terms: "india-public-v1", privacy: "india-public-v1" };

// Only the two network calls are stubbed. Google's library verifies the test signature and claims.
async function begin(claims = {}, tester = false) {
    const start = tester
        ? await request(app).post(login).set("Origin", "http://localhost:5173").type("form")
            .send(declaration).expect(303)
        : await request(app).get(login).expect(302);
    const params = new URL(start.headers.location).searchParams;
    const state = params.get("state")!;
    const binding = start.headers["set-cookie"][0].split(";")[0];
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: "RS256", kid: "local" };
    const payload = {
        iss: "https://accounts.google.com", sub: "subject", aud: "local-client",
        iat: now, exp: now + 1800, nonce: params.get("nonce"),
        email: "verified@example.org", email_verified: true, ...claims
    };
    const body = [header, payload].map(item => Buffer.from(JSON.stringify(item)).toString("base64url")).join(".");
    const id_token = body + "." + sign("sha256", Buffer.from(body), privateKey).toString("base64url");
    const exchange = vi.spyOn(OAuth2Client.prototype, "getToken").mockImplementation(async () => ({
        tokens: { id_token, access_token: "discard-me" }, res: null
    }));
    const finish = (cookie = binding) => request(app).get(callback)
        .set("Cookie", cookie).query({ code: "one-use", state }).expect(302);
    return { params, state, binding, finish, exchange };
}

it("binds state to one browser, consumes it once and replaces a returning user's session", async () => {
    const { params, state, finish, exchange } = await begin();
    expect(params.get("code_challenge_method")).toBe("S256");
    const tx = await OAuthTransaction.findOne({ stateHash: hashToken(state) }).select("+codeVerifier").orFail();
    expect(generateCodeChallenge(tx.codeVerifier)).toBe(params.get("code_challenge"));
    expect((await finish("unrelated=value")).headers.location).toBe(failed);
    expect(exchange).not.toHaveBeenCalled();

    const response = await finish();
    expect(exchange).toHaveBeenCalledWith(expect.objectContaining({ codeVerifier: tx.codeVerifier }));
    expect(response.headers.location).toBe("http://localhost:5173/auth/success");
    const cookies = response.get("Set-Cookie")!;
    const cookie = cookies.find(value => value.startsWith(SESSION_CONFIG.cookieName + "="))!.split(";")[0];
    const token = cookie.split("=")[1];
    const saved = await AuthSession.findOne().select("+tokenHash").lean().orFail();
    expect(saved.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(saved)).not.toContain(token);
    expect((await finish()).headers.location).toBe(failed);
    await request(app).get("/api/v1/users/me").set("Cookie", cookie).expect(200);

    const second = await begin({ email: "updated@example.org" });
    const result = await second.finish(second.binding + "; " + cookie);
    expect(result.headers.location).toContain("/auth/success");
    expect(await User.countDocuments()).toBe(1);
    await request(app).get("/api/v1/users/me").set("Cookie", cookie).expect(401);
});

it.each([{ nonce: "wrong" }, { email_verified: false }, { aud: "another-client" }, { iss: "other" }])(
    "rejects invalid claims %o without creating an account or session", async claims => {
        const { finish } = await begin(claims);
        expect((await finish()).headers.location).toBe(failed);
        expect(await User.countDocuments()).toBe(0);
        expect(await AuthSession.countDocuments()).toBe(0);
    }
);

it("requires an approved notice, adult declaration and verified invitation before account creation", async () => {
    vi.stubEnv("REGISTRATION_MODE", "invite");
    vi.stubEnv("TESTER_EMAILS", "Verified@example.org");
    vi.stubEnv("APPROVED_NOTICE", "closed");
    await request(app).get(login).expect(403);
    vi.stubEnv("APPROVED_NOTICE", "india-public-v1");
    await request(app).get(login).expect(302).expect("Location", "/registration.html");
    await request(app).post(login).set("Origin", "http://localhost:5173").send({ eligible: "yes" }).expect(403);
    expect(await OAuthTransaction.countDocuments()).toBe(0);
    const other = await begin({ email: "other@example.org" }, true);
    expect((await other.finish()).headers.location).toBe(failed);
    expect(await User.countDocuments()).toBe(0);
    expect(await AuthSession.countDocuments()).toBe(0);
    const allowed = await begin({}, true);
    expect((await allowed.finish()).headers.location).toContain("/auth/success");
    expect((await User.findOne().orFail()).testerNotice).toBe("india-public-v1");
});

it("keeps public sign-in closed by default and rechecks access at callback", async () => {
    vi.stubEnv("APPROVED_NOTICE", "india-public-v1");
    vi.stubEnv("REGISTRATION_MODE", undefined);
    await request(app).get(login).expect(403);
    vi.stubEnv("REGISTRATION_MODE", "public");
    vi.stubEnv("APPROVED_NOTICE", "india-test-v1");
    await request(app).get(login).expect(403);
    vi.stubEnv("APPROVED_NOTICE", "india-public-v1");
    const pending = await begin({}, true);
    vi.stubEnv("REGISTRATION_MODE", "closed");
    expect((await pending.finish()).headers.location).toBe(failed);
    expect(await User.countDocuments()).toBe(0);
});

it("requires independent declarations before Google and admits a verified adult without a list", async () => {
    vi.stubEnv("REGISTRATION_MODE", "public");
    vi.stubEnv("APPROVED_NOTICE", "india-public-v1");
    vi.stubEnv("TESTER_EMAILS", undefined);
    for (const invalid of [{age:"teen"}, {age:"under16"}, {resident:""}, {terms:""}, {privacy:"india-test-v1"}]) {
        await request(app).post(login).set("Origin", "http://localhost:5173").type("form")
            .send({ ...declaration, ...invalid }).expect(403);
    }
    expect(await OAuthTransaction.countDocuments()).toBe(0);
    const allowed = await begin({ picture: "https://example.org/avatar.jpg" }, true);
    expect((await allowed.finish()).headers.location).toContain("/auth/success");
    const user = await User.findOne().select("+aiRecommendationConsent").orFail();
    expect(user.testerNotice).toBe(declaration.terms);
    expect(user.testerAcceptedAt).toBeInstanceOf(Date);
    expect(user.aiRecommendationConsent).toBeUndefined();
    expect(user.avatarUrl).toBeUndefined();
});
