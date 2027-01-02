import { syntheticNoTarget } from "../src/tests/fixtures/aiRecommendation.fixture.ts";
import { GROQ_MODEL } from "../src/services/ai/provider.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createAuthSession } from "../src/services/authSession.service.ts";
import { setSessionCookie } from "../src/utils/authCookies.ts";
import { findOrCreateGoogleUser } from "../src/services/authUser.service.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { openBrowser } from "./chromium.mjs";
import Exercise from "../src/models/exercise.model.ts";
import WorkoutPlan from "../src/models/workoutPlan.model.ts";
import { exerciseSeed } from "../src/seeds/exercise.seed.ts";
import { workoutPlanSeed } from "../src/seeds/workoutPlan.seed.ts";

test("production shell, private API and training journal in Chromium", { timeout: 180000 }, async (t) => {
    // Preserve consent, reservation, semantic validation and SDK checks. Only the provider transport is synthetic.
    const originalFetch = globalThis.fetch;
    process.env.GROQ_API_KEY = "test-only";
    let providerCalls = 0;
    globalThis.fetch = async (url, init) => {
        const where = new URL(url.url ?? url);
        if (where.hostname === "127.0.0.1") return originalFetch(url, init);
        assert.equal(where.hostname, "api.groq.com");
        const payload = JSON.parse(init.body);
        providerCalls++;
        const schema = payload.response_format.json_schema;
        if (schema.name === "guided_coach" && !schema.schema.properties.days)
            return new Response("Unavailable", { status: 503 });
        const output = schema.name === "guided_coach" ? { days: [[0]] } : syntheticNoTarget();
        return Response.json({
            model: GROQ_MODEL,
            choices: [
                { finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(output) } },
            ],
            usage: { prompt_tokens: 20, completion_tokens: 12, total_tokens: 32 },
        });
    };
    t.after(() => {
        globalThis.fetch = originalFetch;
    });
    const mongo = await MongoMemoryServer.create();
    let browser, server;
    t.after(async () => {
        // Stop browser requests before disconnecting the temporary database.
        try {
            await browser?.close();
        } finally {
            if (server) {
                await new Promise((done) => {
                    server.close(done);
                    server.closeAllConnections();
                });
            }
            await mongoose.disconnect();
            await mongo.stop();
        }
    });
    await mongoose.connect(mongo.getUri("GymTracker_Browser_Test"));
    await Exercise.insertMany(exerciseSeed);
    const { user } = await findOrCreateGoogleUser({
        googleId: "browser-fixture",
        name: "Test athlete",
        email: "athlete@example.org",
    });
    await WorkoutPlan.insertMany(workoutPlanSeed.map((plan) => ({ ...plan, userId: user._id })));
    process.env.NODE_ENV = "test";
    process.env.SERVE_FRONTEND = "false";
    const host = express();
    let api;
    // Issue a real session on this ephemeral loopback fixture in place of Google's consent UI.
    host.post("/test-session", async (req, res) => {
        if (req.get("origin") !== process.env.FRONTEND_ORIGINS) return res.sendStatus(403);
        const session = await createAuthSession(user._id);
        setSessionCookie(res, session.token, session.expiresAt);
        res.sendStatus(204);
    });

    const dist = resolve("../frontend/dist-e2e");
    // Visual edge cases are confined to the disposable browser host. No records are rewritten.
    let scenario;
    host.get("/api/v1/ai/coach/quota", (_req, res, next) => {
        if (scenario !== "exhausted") return next();
        res.json({ success: true, data: { limit: 5, remaining: 0, windowHours: 24 } });
    });
    const dashboardReady = Promise.withResolvers();
    host.get("/api/v1/dashboard", (_req, res, next) => {
        if (scenario === "loading") return dashboardReady.promise.then(() => next());
        if (scenario !== "rest") return next();
        res.json({ success: true, data: scenarioData });
    });
    let scenarioData;
    let interrupted = false;
    let hold = false;
    host.use("/api/v1/workouts", (req,res,next)=>{
        if (scenario === "conflict" && req.method !== "GET") {
            return res.status(409).json({ message: "Workout changed on another device." });
        }
        if (hold && req.method!=="GET") return res.sendStatus(503);
        if (req.path.endsWith("/finish") && !interrupted) {
            const json = res.json.bind(res);
            res.json = data => {
                if (!data.success) return json(data);
                interrupted = true;
                res.destroy();
                return res;
            };
        }
        next();
    });
    // Exercise the real browser's Origin behavior without sending credentials to Google.
    host.get("/registration.html", (_req, res, next) => {
        res.set("Referrer-Policy", "no-referrer");
        next();
    });
    host.post("/api/v1/auth/google", express.urlencoded({ extended: false }), (req, res) => {
        const accepted = req.get("origin") === url && req.body.age === "adult" && req.body.resident === "yes" &&
            req.body.terms === "india-public-v1" && req.body.privacy === "india-public-v1";
        res.status(accepted ? 200 : 403).send(accepted ? "Registration declaration received" : "Invalid registration request");
    });
    // Pace this combined multi-session test within the real API request window.
    let windowEnds = 0;
    host.use("/api", (req, res, next) => {
        if (!windowEnds) windowEnds = Date.now() + 61000;
        req.url = "/api" + req.url;
        api(req, res, next);
    });
    host.use((_req, res, next) => {
        res.set("Content-Security-Policy", "connect-src 'self'");
        next();
    });
    let nextRelease = false;
    const workerSource = await readFile(resolve(dist, "sw.js"), "utf8");
    const originalCache = workerSource.match(/gymtracker-shell-[a-f0-9]+/)[0];
    const updatedCache = originalCache + "-updated";
    const activation = Promise.withResolvers();
    host.post("/test-worker-activated", (_req, res) => {
        activation.resolve();
        res.sendStatus(204);
    });
    host.get("/sw.js", (_req, res) => {
        res.type("application/javascript")
            .set("Cache-Control", "no-store")
            .send(
                nextRelease
                    ? workerSource.replace(originalCache, updatedCache) +
                          "\nself.addEventListener('activate',e=>e.waitUntil(fetch('/test-worker-activated',{method:'POST'})));"
                    : workerSource,
            );
    });
    host.use(express.static(dist));
    host.get("/{*route}", (_req, res) => res.sendFile(resolve(dist, "index.html")));
    server = host.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    process.env.FRONTEND_ORIGINS = url;
    api = (await import("../src/app.ts")).default;
    assert.equal((await fetch(url, { signal: AbortSignal.timeout(5000) })).status, 200);
    browser = await openBrowser(url);
    const { send, evaluate, wait } = browser;
    const q = (s) => "document.querySelector(" + JSON.stringify(s) + ")";
    async function click(selector) {
        const el = q(selector);
        await wait(el + " && !" + el + ".matches(':disabled')");
        await evaluate(el + ".click()");
    }
    async function button(label) {
        const el = `[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===${JSON.stringify(label)} && !b.matches(':disabled') && b.getClientRects().length)`;
        await wait(el);
        await evaluate(el + ".click()");
    }
    async function waitAsync(expression) {
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(expression)) return;
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
        assert.fail("Service worker transition timed out");
    }
    async function capture(label, width) {
        if (!process.env.GYM_SCREEN_DIR) return;
        // Capture the settled screen after navigation, theme changes and transient save notices.
        await wait("!document.querySelector('.journal-toast')");
        await evaluate(
            // A paused or scroll-driven animation can stay pending indefinitely.
            `Promise.race([new Promise(resolve => setTimeout(resolve, 1000)),
                Promise.all(document.getAnimations().filter(a => a.playState === "running" &&
                    Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a => a.finished.catch(() => {})))])`,
        );
        const dir = resolve(process.env.GYM_SCREEN_DIR);
        await mkdir(dir, { recursive: true });
        const { data } = await send("Page.captureScreenshot", { format: "png" });
        await writeFile(
            resolve(dir, label.toLowerCase().replaceAll(" ", "-") + "-" + width + ".png"),
            Buffer.from(data, "base64"),
        );
    }
    async function verifyWidth(label) {
        await evaluate("window.scrollTo(0,0); document.querySelector('main')?.scrollTo(0,0)");
        for (const width of [320, 360, 375, 390, 412, 430, 768, 1024, 1440, 1920]) {
            await send("Emulation.setDeviceMetricsOverride", {
                width,
                height: 880,
                deviceScaleFactor: 1,
                mobile: width < 768,
            });
            await evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))");
            if (label.startsWith("Welcome") || label === "Offline") {
                await send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
                assert.ok(
                    await evaluate(
                        "[...document.querySelectorAll('.tour-switch button, .welcome-tour .cta')].every(b => b.scrollWidth <= b.clientWidth && b.getBoundingClientRect().height >= 44)",
                    ),
                    label + " control bounds at " + width,
                );
            }
            if (width === 390 || width === 1440) {
                await capture(label, width);
                const theme = await evaluate("document.documentElement.dataset.theme");
                const alternate = theme === "light" ? "dark" : "light";
                if (process.env.GYM_SCREEN_DIR && !label.startsWith("Profile") && !label.endsWith("light")) {
                    await evaluate("document.documentElement.dataset.theme=" + JSON.stringify(alternate));
                    await capture(label + " " + alternate, width);
                    await evaluate(
                        theme
                            ? "document.documentElement.dataset.theme=" + JSON.stringify(theme)
                            : "delete document.documentElement.dataset.theme",
                    );
                }
            }
            if (label === "No active workout") {
                assert.ok(await evaluate("Array.from(document.querySelectorAll('.quick-start button, .quick-start summary')).filter(el => el.getClientRects().length).every(el => el.getBoundingClientRect().height >= 44 && el.scrollWidth <= el.clientWidth)"), "Quick Start controls at " + width);
            }
            if (label.startsWith("Profile")) {
                assert.ok(
                    await evaluate(`(() => {
                    const track = document.querySelector('.appearance');
                    const box = track.getBoundingClientRect();
                    return track.querySelectorAll('[aria-pressed=true]').length === 1 &&
                        [...track.children].every(b => b.scrollWidth <= b.clientWidth &&
                            b.getBoundingClientRect().left >= box.left && b.getBoundingClientRect().right <= box.right);
                })()`),
                    label + " appearance at " + width,
                );
            }
            if (width === 375)
                assert.equal(await evaluate("document.querySelectorAll('main img:not([alt])').length"), 0);
            if (width === 430)
                assert.equal(
                    await evaluate(
                        "Array.from(document.querySelectorAll('main input:not([type=hidden]),main select,main textarea')).filter(x=>x.getClientRects().length&&!x.labels.length&&!x.hasAttribute('aria-label')&&!x.hasAttribute('aria-labelledby')).map(x=>x.name||x.tagName).join(',')",
                    ),
                    "",
                    label + " requires input labels",
                );
            if (await evaluate("document.documentElement.scrollWidth > innerWidth")) {
                const overflow = await evaluate(
                    "[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>[e.tagName,e.className?.toString().slice(0,70)])",
                );
                assert.fail(label + " overflow at " + width + " " + JSON.stringify(overflow));
            }
        }
        await send("Emulation.setDeviceMetricsOverride", {
            width: 844,
            height: 390,
            deviceScaleFactor: 1,
            mobile: true,
        });
        assert.equal(
            await evaluate("document.documentElement.scrollWidth>innerWidth"),
            false,
            label + " landscape",
        );
        await send("Emulation.setDeviceMetricsOverride", {
            width: 390,
            height: 844,
            deviceScaleFactor: 1,
            mobile: true,
        });
    }
    async function has(value) {
        await wait("document.body?.innerText.includes(" + JSON.stringify(value) + ")");
    }
    async function visit(path) {
        const anchor = `[...document.querySelectorAll('a')].find(a => a.getAttribute('href') === ${JSON.stringify(path)} && a.getClientRects().length)`;
        if (!(await evaluate("Boolean(" + anchor + ")"))) {
            await send("Page.navigate", { url: url + path });
            await wait("location.pathname === " + JSON.stringify(path));
            return;
        }
        await wait(anchor);
        await evaluate(anchor + ".click()");
        await wait("location.pathname === " + JSON.stringify(path));
    }
    async function fill(selector, value) {
        const el = q(selector);
        await wait(el + " && !" + el + ".matches(':disabled')");
        await evaluate(
            `Object.getOwnPropertyDescriptor(Object.getPrototypeOf(${el}),'value').set.call(${el},${JSON.stringify(value)}); ${el}.dispatchEvent(new Event('input',{bubbles:true}))`,
        );
    }
    async function tapCompleteSet() {
        const selector = "form.aw-row button[value=complete]";
        await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
        await evaluate(q(selector) + ".scrollIntoView({block:'center'})");
        const target = await evaluate(`(() => {
            const button = ${q(selector)}, box = button.getBoundingClientRect();
            const x = box.x + box.width / 2, y = box.y + box.height / 2;
            return {x,y,width:box.width,height:box.height,reachable:button.contains(document.elementFromPoint(x,y))};
        })()`);
        assert.ok(
            target.width >= 44 && target.height >= 44 && target.reachable,
            "Complete Set is visible and touch-sized",
        );
        await send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: target.x, y: target.y }],
        });
        await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    }
    async function unlock() {
        assert.equal(await evaluate("fetch('/test-session', {method:'POST'}).then(r => r.status)"), 204);
        await send("Page.reload");
    }
    t.diagnostic("Temporary database and Chromium ready");
    await has("Continue with Google");
    await verifyWidth("Welcome");
    for (const feature of ["Log", "Progress", "Plan"]) {
        await button(feature);
        await wait(
            "document.querySelector('.welcome-tour [aria-pressed=true]')?.innerText.trim() === " +
                JSON.stringify(feature),
        );
        if (feature !== "Plan") await verifyWidth("Welcome " + feature);
    }
    assert.equal(providerCalls, 0);
    assert.equal(await evaluate(q("a.cta") + ".getAttribute('href')"), "/api/v1/auth/google");
    assert.equal(await evaluate("fetch('/api/v1/auth/session').then(r=>r.status)"), 401);
    await send("Page.navigate", { url: url + "/registration.html" });
    await wait(q("#adult"));
    await click("#teen");
    await has("Access for ages 16–17 is pending");
    assert.equal(await evaluate("document.querySelector('button[type=submit]').getClientRects().length"), 0);
    await click("#young");
    await has("unavailable to people under 16");
    await click("#adult");
    await click("input[name=resident]");
    await click("input[name=terms]");
    assert.equal(await evaluate("document.forms[0].checkValidity()"), false);
    await click("input[name=privacy]");
    await button("Continue with Google");
    await has("Registration declaration received");
    await visit("/");
    await has("Continue with Google");
    await unlock();
    await has("About you");
    await wait(q("[name=name]") + ".value.length>0");
    assert.equal(await evaluate(q("[name=name]") + ".value"), "Test athlete");
    await verifyWidth("Onboarding");
    await fill("[name=name]", "Test athlete");
    await fill("[name=dateOfBirth]", "2000-02-15");
    // Exercise the minimal journal without height or goals.
    await evaluate("window.setupDocument = true");
    scenario = "loading";
    await button("Get started");
    await wait(q(".shell13 .loading13"));
    await evaluate(`window.installOffered = new Event("beforeinstallprompt", {cancelable:true});
        window.installOffered.prompt = async () => { window.installPromptCalls = (window.installPromptCalls || 0) + 1 };
        window.dispatchEvent(window.installOffered)`);
    assert.equal(await evaluate(q("main .install-app")), null);
    assert.equal(await evaluate("window.installPromptCalls || 0"), 0);
    scenario = undefined;
    dashboardReady.resolve();
    await wait("/Good (morning|afternoon|evening), Test/.test(document.querySelector('main h1')?.innerText)");
    await button("Log activity");
    await fill("dialog input[name=steps]", "4321");
    await button("Save activity");
    await button("Edit activity");
    await wait("document.querySelector('dialog input[name=steps]')?.value === '4321'");
    await button("Close");
    await button("View trends");
    await has("1 day recorded");
    await button("Close");
    assert.equal(await evaluate("!!document.querySelector('.install-app')"), false);
    await wait("document.querySelector('.nav13 a[aria-current=page]')?.innerText === 'Today'");
    await verifyWidth("Dashboard");
    await wait("/Good (morning|afternoon|evening), Test/.test(document.querySelector('main h1')?.innerText)");
    assert.equal(await evaluate("window.setupDocument"), true);
    await has("Continue setup");
    await verifyWidth("Setup reminder");
    assert.equal(providerCalls,0);
    await click('.mobile-account');
    await button("Install GymTracker");
    assert.equal(await evaluate("window.installPromptCalls"), 1);
    await click('.nav13 a[href="/"]');
    await button("Later");
    await wait("!document.querySelector('.setup-reminder')");
    await send("Page.reload");
    await wait("/Good (morning|afternoon|evening), Test/.test(document.querySelector('main h1')?.innerText)");
    assert.equal(await evaluate("!!document.querySelector('.setup-reminder')"),false);
    await visit("/profile");
    await has("Finish setup");
    await click('a[href="/setup"]');
    await has("1 of 5 complete");
    await verifyWidth("Setup checklist");
    await button("Equipment");
    await click('[name=availableEquipment]');
    await button("Save and continue");
    await has("2 of 5 complete");
    await send("Page.reload");
    await has("2 of 5 complete");
    await button("Equipment");
    assert.equal(await evaluate(q('[name=availableEquipment]')+'.checked'),true);
    await button("Back to checklist");
    await button("Training preferences");
    await click('[value=Beginner]');
    await button("Save and continue");
    await has("3 of 5 complete");
    await button("Personalization");
    await button("Save and continue");
    await has("4 of 5 complete");
    await button("Training plan");
    await evaluate("const planChoice=document.querySelector('[name=template]'); planChoice.value='freestyle'");
    await button("Save and continue");
    await has("Setup complete");
    assert.equal(providerCalls,0);
    await visit("/");
    await wait("/Good (morning|afternoon|evening), Test/.test(document.querySelector('main h1')?.innerText)");
    assert.equal(await evaluate("!!document.querySelector('.setup-reminder')"),false);

    if (process.env.GYM_E2E_SCREENSHOT) {
        const { data } = await send("Page.captureScreenshot");
        await writeFile(process.env.GYM_E2E_SCREENSHOT, Buffer.from(data, "base64"));
    }
    await visit("/profile");
    await button("System");
    for (const value of ["dark", "light"]) {
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
        await wait(
            "getComputedStyle(document.documentElement).backgroundColor === '" +
                (value === "dark" ? "rgb(12, 17, 27)" : "rgb(245, 246, 248)") +
                "'",
        );
    }
    await button("Light");
    await wait("localStorage.getItem('gymtracker-theme') === 'light'");
    await send("Page.reload");
    await has("Personal Profile");
    assert.equal(await evaluate("document.documentElement.dataset.theme"), "light");
    await verifyWidth("Profile light");
    await visit("/");
    await wait("/Good (morning|afternoon|evening), Test/.test(document.querySelector('main h1')?.innerText)");
    await wait("document.querySelector('.sync-status[data-ready=true]')?.getClientRects().length === 0");
    assert.equal(await evaluate("document.querySelectorAll('.today-grid .insight, .today-grid .strength-bars, .today-grid .upcoming .row13').length"), 0);
    await click('.upcoming summary');
    await wait(q('.upcoming a[href^="/exercises/"]'));
    await click('.upcoming summary');
    await wait("!document.querySelector('.upcoming .row13')");
    await verifyWidth("Dashboard light");
    scenarioData = await evaluate("fetch('/api/v1/dashboard').then(r=>r.json()).then(j=>j.data)");
    scenarioData.today = {
        ...scenarioData.today,
        status: "Rest Day",
        canStartWorkout: false,
        canSkipWorkout: false,
    };
    scenarioData.attendance.calendar = [{ date: scenarioData.today.date, status: "Rest Day" }];
    scenario = "rest";
    await send("Page.reload");
    await has("Time to recover");
    assert.equal(await evaluate("document.querySelector('.hero-actions button')"), null);
    await verifyWidth("Rest day");
    await visit("/workout");
    await has("Time to recover");
    await wait(q(".quick-start .hero-actions .cta") + "?.innerText.trim() === 'Start freestyle'");
    assert.equal(await evaluate("document.querySelectorAll('.quick-start .cta').length"), 1);
    scenario = undefined;
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('nav a'),a=>a.textContent)"), [
        "Today",
        "Plan",
        "Workout",
        "Progress",
        "Coach",
    ]);
    await visit("/workout");
    await has("Start freestyle");
    await verifyWidth("No active workout");
    assert.equal(await evaluate("document.querySelectorAll('.quick-start .cta').length"),1);
    assert.equal(await evaluate("document.querySelectorAll('.quick-start .upcoming .row13').length"),0);
    await click('.quick-options summary');
    await has("Start unscheduled");
    await click('.quick-options summary');
    await click('.quick-start .upcoming summary');
    await wait(q('.quick-start .upcoming a[href^="/exercises/"]'));
    await click('.quick-start .upcoming summary');
    await wait("!document.querySelector('.quick-start .upcoming .row13')");
    await visit("/profile");
    await button("Dark");
    assert.equal(await evaluate("document.documentElement.dataset.theme"), "dark");
    await click(".profile-edit summary");
    await fill("[name=name]", "Test athlete");
    await fill("[name=dateOfBirth]", "2000-02-15");
    await fill("[name=height]", "173");
    await click(".profile-edit input[type=checkbox]");
    await click(".profile-edit form [type=submit]");
    await has("Profile saved successfully.");
    await evaluate("document.querySelector('.profile-edit').open=false");
    await verifyWidth("Profile");
    await evaluate("[...document.querySelectorAll('summary')].find(el=>el.textContent==='Training and preferences').click()");
    await evaluate("window.preferencesDocument=true");
    await button("Save preferences");
    await has("Preferences saved");
    assert.equal(await evaluate("window.preferencesDocument"),true);
    await button("Log out");

    await has("Continue with Google");

    await send("Page.reload");

    await has("Your journal is private");

    await unlock();

    await has("Personal Profile");

    await send("Page.reload");

    await has("Personal Profile");
    await click('.nav13 a[href="/progress"]');
    await click('main a[href="/measurements"]');
    await wait(q('.nav13 .active') + "?.pathname === '/progress'");
    await click(".optional-measures summary");
    await fill(".optional-measures textarea", "Measured after training");
    await click(".optional-measures summary");
    await fill("[name=weight]", "75");
    await button("Save Measurement");
    await has("75 kg");
    await has("Measured after training");
    await verifyWidth("Measurements");
    await click(".measurement-trends summary");
    await wait(q('.measurement-trends select'));
    await visit("/progress");
    await has("Body composition");
    await verifyWidth("Progress");
    assert.equal(await evaluate("document.body.innerText.includes('Measurement trends')"),false);
    await click('[aria-label="Progress options"]');
    await button("Refresh training data");
    await button("Body composition");
    await has("Measurement trends");
    await click('.progress-list details summary');
    await evaluate(`window.trendMetric=[...document.querySelectorAll("select")].find(s=>s.querySelector("[value=waist]"));
        trendMetric.value="waist";trendMetric.dispatchEvent(new Event("change",{bubbles:true}))`);
    await button("Refresh Analytics");
    await wait("!document.querySelector('.progress-list details button').disabled");
    assert.ok(await evaluate("trendMetric.isConnected && trendMetric.value === 'waist'"));
    await visit("/");
    await click('[aria-label="Workout options"]');
    await button("Skip Workout");
    await verifyWidth("Skip sheet");
    await button("Go back");
    await send("Network.enable");
    const network = offline => send("Network.emulateNetworkConditions", {
        offline, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    await network(true);
    await button("Start Workout");
    await wait(q("form.aw-row"));
    assert.equal(await evaluate("document.querySelector('.nav13').getClientRects().length"), 0);
    await verifyWidth("Workout");
    assert.ok(await evaluate(q(".sync-status summary") + ".getBoundingClientRect().height >= 44"));
    await evaluate(q("form.aw-row") + ".scrollIntoView({block:'center'})");
    await capture("Set entry", 390);
    assert.equal(await evaluate("document.querySelectorAll('.aw-grid').length"), 1);
    await fill("form.aw-row input[name=weight]", "42");
    await click("[aria-label='Exercise options']");
    await button("Pin exercise");
    await button("Next exercise");
    await wait("document.querySelectorAll('.aw-grid').length===2");
    await click("[aria-label='Exercise options']");
    await button("Unpin");
    await click(".aw-name[aria-expanded=false]");
    await wait(q("form.aw-row input[name=weight]") + ".value==='42'");
    await click("[aria-label='Exercise options']");
    const alternative = 'select[aria-label="Alternative exercise"]';
    await wait(q(alternative) + "?.options.length > 1 && !" + q(alternative) + ".matches(':disabled')");
    // The option initially shows a slug while the catalog is loading.
    const slug = await evaluate(q(alternative) + ".options[1].value");
    const chosen = exerciseSeed.find((exercise) => exercise.slug === slug)?.name;
    assert.ok(chosen, "The alternative must resolve to a seeded exercise");
    await wait(q(alternative) + ".options[1].text === " + JSON.stringify(chosen));
    await evaluate(
        `const choice=${q(alternative)}; choice.value = choice.options[1].value; choice.dispatchEvent(new Event("change", {bubbles:true}));`,
    );
    await wait(q(".aw-name[aria-expanded=true] strong") + ".textContent.trim() === " + JSON.stringify(chosen));
    // A pending value from the original barbell must never become a dumbbell load.
    assert.equal(await evaluate(q("form.aw-row input[name=weight]") + ".value"), "");
    await fill("form.aw-row input[name=weight]", "15");
    await fill("form.aw-row input[name=reps]", "10");
    await fill("form.aw-row:nth-of-type(2) input[name=reps]", "12");
    await tapCompleteSet();
    await wait(q('form.aw-row[data-complete="true"]'));
    await wait("document.querySelector('.aw-rest[data-running]')");
    await capture("Rest timer", 390);
    await click('[aria-label="Pause rest"]');
    assert.equal(await evaluate(q("form.aw-row:nth-of-type(2) input[name=reps]") + ".value"), "12");
    const paused = await evaluate(q(".aw-rest strong") + ".textContent");
    await click('[aria-label="Set 1 options"]');
    await fill("input[name=rpe]", "8");
    await button("Apply correction");
    await wait("!document.querySelector('dialog')");
    assert.equal(await evaluate(q(".aw-rest strong") + ".textContent"), paused);
    await click('[aria-label="Set 1 options"]');
    assert.equal(await evaluate(q("input[name=rpe]") + ".value"), "8");
    await button("Close");
    await button("Cardio");
    await fill("input[name=durationMinutes]", "20");
    await button("Close");
    await button("Add exercise");
    const extraSelector = 'select[aria-label="Extra exercise"]';
    await wait(q(extraSelector) + ".options.length > 288");
    await fill('dialog input[type=search]', "smith rdl");
    await wait(q(extraSelector) + ".options[1]?.value === 'smith-machine-romanian-deadlift'");
    await fill('dialog input[type=search]', "");
    await wait(q(extraSelector) + ".options.length > 288");
    const extraSlug = await evaluate(q(extraSelector) + ".options[1].value");
    await evaluate(
        `const extra=${q(extraSelector)}; extra.value=${JSON.stringify(extraSlug)}; extra.dispatchEvent(new Event("change",{bubbles:true}));`,
    );
    await button("Close");
    await click('[aria-label="Workout options"]');
    await fill('[aria-label="Workout notes"]', "Fixture workout note");
    // Navigation can abort a pending IndexedDB transaction. Verify durability before closing the page.
    await waitAsync(`new Promise(resolve => {
        const open = indexedDB.open("gymtracker-v2");
        open.onsuccess = () => {
            const db = open.result;
            const rows = db.transaction("journal").objectStore("journal").getAll();
            rows.onsuccess = () => resolve(rows.result.some(row =>
                row.drafts?.["gymtracker-active-draft"]?.includes("Fixture workout note")));
            db.close();
        };
    })`);
    await evaluate("sessionStorage.clear()");
    await send("Page.navigate",{url:"about:blank"});
    await wait("location.href === 'about:blank'");
    await visit("/");
    await wait(q(".resume-workout"));
    await click('.nav13 a[href="/plans"]');
    await has("My Plan");
    await click('main a[href="/exercises"]');
    await has("Exercise Library");
    await wait(q('.nav13 .active') + "?.pathname === '/plans'");
    await evaluate("document.querySelector('main input[type=search]').focus()");
    await wait("!document.querySelector('.nav13').getClientRects().length && !document.querySelector('.resume-workout').getClientRects().length");
    await evaluate("document.activeElement.blur()");
    await click('.nav13 a[href="/progress"]');
    await click('main a[href="/history"]');
    await has("Workout History");
    await wait(q('.nav13 .active') + "?.pathname === '/progress'");
    await wait(q('.resume-workout') + ".getBoundingClientRect().bottom <= " + q('.nav13') + ".getBoundingClientRect().top");
    assert.ok(await evaluate("document.querySelector('main').getBoundingClientRect().bottom <= document.querySelector('.resume-workout').getBoundingClientRect().top"));
    await verifyWidth("Resume navigation");
    await click('.resume-workout');
    await wait(q(".aw-rest strong") + "?.textContent === " + JSON.stringify(paused));
    assert.equal(await evaluate(q("form.aw-row:nth-of-type(2) input[name=reps]") + ".value"), "12");
    await click('[aria-label="Workout options"]');
    assert.equal(await evaluate(q('[aria-label="Workout notes"]') + ".value"), "Fixture workout note");
    await button("Close");
    await button("Cardio");
    assert.equal(await evaluate(q("input[name=durationMinutes]") + ".value"), "20");
    await button("Close");
    await click('[aria-label="Resume rest"]');
    const timerDeadline =
        "JSON.parse(sessionStorage.getItem(Object.keys(sessionStorage).find(key=>key.startsWith('gymtracker-rest-'))))?.deadline";
    await wait(timerDeadline);
    const deadline = await evaluate(timerDeadline);
    // Resuming schedules an async journal write. Reload only once the durable
    // copy agrees with the tab, otherwise navigation can abort that write.
    await waitAsync(`new Promise(resolve => {
        const open = indexedDB.open("gymtracker-v2");
        open.onsuccess = () => {
            const db = open.result;
            const rows = db.transaction("journal").objectStore("journal").getAll();
            rows.onsuccess = () => resolve(rows.result.some(row =>
                JSON.parse(row.drafts?.["gymtracker-rest-" + row.active?._id] ?? "null")?.deadline === ${deadline}));
            db.close();
        };
    })`);
    await send("Page.reload");

    await wait(q("form.aw-row"));

    assert.equal(
        await evaluate("Boolean(document.querySelector('input[name=pin]'))"),
        false,
        "Session should remain authenticated after reload",
    );
    await has("Pause");
    await wait(timerDeadline);
    assert.equal(await evaluate(timerDeadline), deadline);
    await button("Add exercise");
    await wait(q(extraSelector) + ".value === " + JSON.stringify(extraSlug));
    await button("Close");
    assert.equal(await evaluate(q("form.aw-row:nth-of-type(2) input[name=reps]") + ".value"), "12");
    await click('[aria-label="Workout options"]');
    assert.equal(await evaluate(q('[aria-label="Workout notes"]') + ".value"), "Fixture workout note");
    await button("Close");
    await button("Cardio");
    assert.equal(await evaluate(q("input[name=durationMinutes]") + ".value"), "20");
    await button("Close");
    const { cookies } = await send("Network.getCookies", {
        urls: [url],
    });

    const sessionCookie = cookies.find((cookie) => cookie.name === "gymtracker_v2_session");

    assert.ok(sessionCookie);
    assert.equal(sessionCookie.httpOnly, true);

    assert.ok(!(await evaluate("document.cookie.includes('gymtracker_v2_session=')")));

    assert.ok(
        !(await evaluate(
            `[localStorage, sessionStorage].some(storage =>
            Object.values(storage).some(value =>
                value.includes(${JSON.stringify(sessionCookie.value)})
            )
        )`,
        )),
    );
    await button("Cardio");
    await button("Add Cardio");
    await has("Update Cardio");
    await button("Remove Cardio");
    await button("Go back");
    await button("Close");
    await button("Pause");
    await button("Resume");
    await button("Finish");
    await verifyWidth("Finish confirmation");
    await button("Mark complete");
    await button("Confirm");
    await has("Workout complete");
    await click('.aw-receipt a[href^="/history/"]');
    await wait("location.pathname.startsWith('/history/')");
    await has("Fixture workout note");
    await has("Offline");
    await network(false);
    await wait(q('.sync-status[data-ready=true]') + "?.textContent.includes('All changes synchronized')");
    assert.ok(interrupted);
    assert.equal(await mongoose.connection.collection("workoutsessions").countDocuments({status:"Completed"}),1);
    assert.equal(await evaluate("sessionStorage.getItem('gymtracker-active-draft')"), null);
    assert.equal(await evaluate("sessionStorage.getItem('gymtracker-extra-exercise')"), null);
    await verifyWidth("Workout details");
    await visit("/");
    await has("Workout complete");
    await verifyWidth("Completed day");
    await click(".today-list:last-child summary");
    await wait(q('.today-list a[href^="/history/"]'));
    await visit("/exercises");
    await has("Total exercises:");
    await verifyWidth("Exercises");
    await button("Filters");
    await wait(q("dialog select[name=difficulty]"));
    await evaluate("document.querySelector('dialog select[name=difficulty]').value='Beginner'");
    await button("Apply filters");
    await has("Filters (1)");
    await has("Total exercises:");
    await button("Filters (1)");
    assert.equal(await evaluate(q("dialog select[name=difficulty]")+".value"),"Beginner");
    await button("Clear filters");
    await has("Total exercises:");
    await button("Filters");
    await button("Cancel");

    await click('main a[href^="/exercises/"]');
    await has("Exercise Progress");
    await verifyWidth("Exercise details");
    for (const [path, title] of [
        ["/plans", "My Plan"],
        ["/calendar", "Attendance Summary"],
        ["/history", "Workout History"],
    ]) {
        await visit(path);
        await has(title);
        await verifyWidth(title);
        if (path === "/calendar") {
    await click('.calendar-layout button[aria-pressed=false]');
    assert.equal(await evaluate("document.querySelectorAll('.calendar-layout button[aria-pressed=true]').length"),1);
        }
    }
    await visit("/plans");
    await button("Templates");
    await has("Copy to my programs");
    await button("Schedule");
    await has("Fixed rest days");
    await button("My Plan");
    await button("Create plan");
    await wait(q('dialog a[href="/coach?program=1"]'));
    await button("Build manually");
    await fill(".fields input", "Fixture strength");
    await button("Next");
    await wait("document.querySelector('progress[aria-label=\"Program builder\"]')?.value === 2");
    await button("Add workout day");
    await button("Add exercise");
    await fill("dialog input[name=search]", "Barbell Bench Press");
    await button("Search library");
    await wait(q('dialog a[href="/exercises/barbell-bench-press"]'));
    await wait("document.querySelector('dialog .catalog a')?.getAttribute('href') === '/exercises/barbell-bench-press'");
    await button("Preview");
    await button("Select exercise");
    await verifyWidth("Program builder");
    await button("Next");
    await button("Save program");
    await button("Activate");
    await button("Confirm");
    const plan = '.plan-card[data-active=true]';
    const options = plan + ' button[aria-haspopup=dialog]';
    await wait(q(plan));
    await verifyWidth("Active program");
    assert.ok(await evaluate("Array.from(document.querySelector('.plan-heading > div').children, el => el.getBoundingClientRect()).every((box,i,rows) => !i || box.top >= rows[i-1].bottom)"));
    await click(options);
    await capture("Plan options", 390);
    await button("Cancel");
    await click(plan + " summary");
    await has("barbell bench press");
    await button("Edit plan");
    await wait(q(".fields input") + "?.value === 'Fixture strength'");
    await button("Next");
    await button("Next");
    await button("Save program");
    await click(options);
    await button("Pause");
    await wait(q(plan + " strong") + "?.textContent.includes('Paused')");
    await click(options);
    await button("Resume");
    await wait(q(plan) + " && !" + q(plan + " strong") + ".textContent.includes('Paused')");
    await click(options);
    await button("Duplicate");
    await has("Other programs (1)");
    await click(".other-plans summary");
    await has("Fixture strength (Copy)");
    await button("Activate");
    await button("Confirm");
    await wait(q(plan + " h2") + "?.innerText === 'Fixture strength (Copy)'");
    await click(options);
    await button("Deactivate");
    await button("Confirm");
    await wait("!document.querySelector('.other-plans') && document.querySelectorAll('.plan-card').length === 2");
    await click('[aria-label="Plan options for Fixture strength (Copy)"]');
    await button("Archive");
    await button("Confirm");
    await wait("document.querySelectorAll('.plan-card').length === 1");
    await button("Activate");
    await button("Confirm");
    await wait(q(plan + " h2") + "?.innerText === 'Fixture strength'");
    await visit("/progress");
    await button("Muscle analysis");
    await has("Blue marks");
    await verifyWidth("Muscle analysis");
    await visit("/workout");
    await button("Optional AI targets");
    await button("Continue without AI");
    assert.equal(providerCalls, 0);
    await visit("/coach");
    await has("I agree to share this data and enable AI");
    assert.equal(await evaluate("document.querySelector('.quota')"), null);
    await button("I agree to share this data and enable AI");
    await has("generations available");
    assert.match(
        await evaluate("document.querySelector('.quota').innerText"),
        /\d+ of \d+ generations available/,
    );
    await verifyWidth("Coach");
    scenario = "exhausted";
    await send("Page.reload");
    await has("Daily limit reached");
    await verifyWidth("Coach limit");
    scenario = undefined;
    await send("Page.reload");
    await has("generations available");
    await click("details:not(.sync-status) summary");
    await button("What is my estimated body fat percentage?");
    await has("Supporting data");
    await verifyWidth("Coach answer");
    await click('[aria-label="Answer history"]');
    await wait(q("main select"));
    await evaluate(
        `const sel=document.querySelector("main select");sel.value="fat";sel.dispatchEvent(new Event("change",{bubbles:true}))`,
    );
    await wait(
        "document.querySelector('main label + button') || document.querySelectorAll('main button').length>=3",
    );
    assert.equal(providerCalls, 0);
    await button("Back to questions");
    await button("Create a program with AI");
    await fill("input[name=days]", "1");
    await button("Request proposal");
    await button("Accept as inactive draft");
    await has("Inactive draft saved");
    if (Date.now() < windowEnds) await new Promise(done => setTimeout(done, windowEnds - Date.now()));
    await visit("/workout");
    await click(".quick-options summary");
    await has("Fixture strength");
    await wait(q(".quick-options fieldset button"));
    await click(".quick-options summary");
    await button("Optional AI targets");
    await wait("document.querySelectorAll('#readiness select').length===7");
    await evaluate("document.querySelectorAll('#readiness select').forEach(el=>{el.selectedIndex=1})");
    await button("Request workout targets");
    await wait(
        "document.body.innerText.includes('No numerical target is recommended')||document.querySelector('main [role=alert]')",
    );
    assert.equal(
        await evaluate("document.querySelector('main [role=alert]')?.innerText??''"),
        "",
        "Calls " + providerCalls + " " + (await evaluate("document.body.innerText.slice(-400)")),
    );
    await button("Follow");
    await has("Choice saved");
    await wait(
        "document.querySelector('button[value=accept]') && !document.body.innerText.includes('Working…')",
    );
    await click("main form details summary");
    await fill("input[name=sets]", "2");
    await button("Save my targets");
    await waitAsync(
        "fetch('/api/v1/ai/recommendations/current').then(r=>r.json()).then(j=>j.data.history.decisionSequence===2)",
    );
    await button("Reject");
    await waitAsync(
        "fetch('/api/v1/ai/recommendations/current').then(r=>r.json()).then(j=>j.data.history.decisionSequence===3)",
    );
    const choices = await evaluate(
        "fetch('/api/v1/ai/recommendations/current').then(r=>r.json()).then(j=>j.data.history.decisionEvents.map(e=>e.action))",
    );
    assert.deepEqual(choices, ["accept", "override", "reject"]);
    assert.equal(providerCalls, 2);
    await visit("/coach");
    await wait("document.querySelectorAll('main details:not(.sync-status)').length===6");
    await evaluate(
        "[...document.querySelectorAll('main details:not(.sync-status)')].find(d=>d.innerText.toLowerCase().includes('recovery')).open=true",
    );
    await button("Do I need a deload?");
    await has("AI unavailable. Continue manually.");
    await verifyWidth("Coach outage");
    assert.equal(providerCalls, 3);
    await visit("/profile");
    await wait("[...document.querySelectorAll('summary')].some(el=>el.textContent==='AI consent and privacy')");
    await evaluate("[...document.querySelectorAll('summary')].find(el=>el.textContent==='AI consent and privacy').click()");
    await button("Revoke consent");
    await has("AI personalization · Off");
    await visit("/workout");
    await evaluate("window.startDocument=true");
    await button("Start freestyle");
    await has("Pause");
    assert.equal(await evaluate("window.startDocument"), true);
    await button("Add exercise");
    await button("Browse Exercise Library");
    await fill("dialog input[name=search]", "Plank");
    await button("Search library");
    await wait(q('dialog a[href="/exercises/plank"]'));
    await evaluate(
        q('dialog a[href="/exercises/plank"]') + ".closest('.between').querySelector('button').click()",
    );
    await button("Select exercise");
    await wait(q('.sync-status[data-ready=true]'));
    await network(true);
    await fill("form.aw-row input[name=durationSeconds]", "30");
    await tapCompleteSet();
    await wait(q('form.aw-row[data-complete="true"]'));
    assert.equal(await evaluate(q(".aw-rest")),null);
    await button("Finish");
    await button("Finish partial");
    await click('.aw-receipt a[href^="/history/"]');
    await has("Partially Completed");
    await verifyWidth("Partial workout");
    // A failed review must never present a destructive resolution. A manual retry
    // racing the reconnect monitor must still replay the existing journal once.
    scenario = "conflict";
    await network(false);
    await has("Conflict requires attention");
    await network(true);
    await button("Review server workout");
    await has("Reconnect to review");
    assert.equal(await evaluate(
        "[...document.querySelectorAll('.sync-status button')].some(b => /Use server version|Discard device copy/.test(b.textContent))"
    ), false);
    scenario = undefined;
    await network(false);
    await button("Sync now");
    await wait(q('.sync-status[data-ready=true]') + "?.textContent.includes('All changes synchronized')");
    await evaluate(
        "[...document.querySelectorAll('summary')].find(s=>s.innerText==='Correct workout record').click()",
    );
    await fill("textarea[name=notes]", "Corrected fixture");
    await button("Correct notes");
    await button("Confirm");
    await has("Corrected fixture");
    await visit("/exercises");
    await has("Private exercises");
    await click("main details:not(.sync-status) summary");
    await button("New private exercise");
    await fill("input[name=name]", "Practice press");
    await fill("textarea[name=instructions]", "Record practice sets.");
    await button("Save exercise");
    await has("Practice press");
    await button("Archive");
    await button("Confirm");
    await wait("!document.body.innerText.includes('Practice press')");
    await wait("!!navigator.serviceWorker.controller");
    const { installabilityErrors } = await send("Page.getInstallabilityErrors");
    assert.deepEqual(installabilityErrors, [], "Chromium installability checks");
    const entries = await evaluate(
        "(async()=>{const c=await caches.open((await caches.keys()).find(k=>k.startsWith('gymtracker-shell-')));return (await c.keys()).map(r=>r.url)})()",
    );
    assert.ok(entries.length > 4 && entries.every((e) => !e.includes("/api/")));
    // Keep the running release until its last tab closes, then open the new cached shell offline.
    await visit("/workout");
    hold = true;
    await evaluate("window.startDocument=true");
    await button("Start freestyle");
    await has("Pause");
    assert.equal(await evaluate("window.startDocument"), true);
    await has("Pause");
    await button("Cardio");
    await fill("input[name=durationMinutes]", "17");
    await button("Add Cardio");
    await has("Update Cardio");
    await button("Close");
    await click('[aria-label="Workout options"]');
    await fill('[aria-label="Workout notes"]', "Across worker update");
    await button("Close");
    await button("Finish");
    await button("Finish Workout");
    await click('.aw-receipt a[href^="/history/"]');
    await has("Across worker update");
    await has("pending");
    nextRelease = true;
    await evaluate(
        "(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();return true})()",
    );
    await waitAsync("navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)");
    assert.ok(await evaluate("caches.has(" + JSON.stringify(originalCache) + ")"));
    await send("Page.navigate", { url: "about:blank" });
    await wait("location.href === 'about:blank'");
    // Wait outside scope until activation finishes before starting another controlled client.
    const activationTimer = setTimeout(
        () => activation.reject(Error("Waiting worker failed to activate")),
        15000,
    );
    try {
        await activation.promise;
    } finally {
        clearTimeout(activationTimer);
    }
    await send("Page.navigate", { url: url + "/history" });
    await wait("location.pathname === '/history' && !!navigator.serviceWorker?.controller");
    await waitAsync("caches.has(" + JSON.stringify(originalCache) + ").then(exists=>!exists)");
    assert.ok(await evaluate("caches.has(" + JSON.stringify(updatedCache) + ")"));
    await send("Network.enable");
    await send("Network.emulateNetworkConditions", {
        offline: true,
        latency: 0,
        downloadThroughput: 0,
        uploadThroughput: 0,
    });
    await send("Page.reload");
    await has("Workout History");
    await has("Offline");
    await has("pending");
    await verifyWidth("Offline");
    await send("Network.clearBrowserCookies");
    hold=false;
    await network(false);
    await has("Continue with Google");
    await network(true);
    await send("Page.reload");
    await has("Your journal is private");
    await network(false);
    await unlock();
    await wait(q('.sync-status[data-ready=true]') + "?.textContent.includes('All changes synchronized')");
    assert.equal(await mongoose.connection.collection("workoutsessions").countDocuments({notes:"Across worker update"}),1);
    assert.equal(await evaluate("document.documentElement.dataset.theme"), "dark");
});
