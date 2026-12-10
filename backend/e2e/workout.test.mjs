import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {randomBytes} from "node:crypto";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import express from "express";
import mongoose from "mongoose";
import {MongoMemoryServer} from "mongodb-memory-server";
import {openBrowser} from "./chromium.mjs";
import Exercise from "../src/models/exercise.model.ts";
import WorkoutPlan from "../src/models/workoutPlan.model.ts";
import {exerciseSeed} from "../src/seeds/exercise.seed.ts";
import {workoutPlanSeed} from "../src/seeds/workoutPlan.seed.ts";

test("production shell, private API and training journal in Chromium", {timeout:180000}, async t => {
    const mongo=await MongoMemoryServer.create();
    t.after(async () => {await mongoose.disconnect(); await mongo.stop();});
    await mongoose.connect(mongo.getUri("GymTracker_Browser_Test"));
    await Exercise.insertMany(exerciseSeed);
    await WorkoutPlan.insertMany(workoutPlanSeed);
    process.env.GYM_AUTH_DISABLED="false";
    const token=randomBytes(32).toString("hex");
    process.env.GYM_ACCESS_TOKEN=token;
    // Use a training day for the API, including on Sunday CI runs.
    if (new Intl.DateTimeFormat("en",{weekday:"long", timeZone:"Asia/Kolkata"}).format(new Date()) === "Sunday") {
        t.mock.timers.enable({apis:["Date"],now:new Date("2026-12-10T08:00:00Z")});
    }
    const {default:api}=await import("../src/app.ts");
    const host=express();
    
    const dist=resolve("../frontend/dist-e2e");
    host.use("/api",(req,res,next) => {req.url="/api"+req.url;api(req,res,next);});
    host.use((_req,res,next) => {res.set("Content-Security-Policy","connect-src 'self'"); next();});
    host.use(express.static(dist));
    host.get("/{*route}",(_req,res) => res.sendFile(resolve(dist,"index.html")));
    const server=host.listen(0,"127.0.0.1");
    t.after(() => {server.closeAllConnections(); server.close();});
    await once(server,"listening");
    const url="http://127.0.0.1:"+server.address().port;
    assert.equal((await fetch(url,{signal:AbortSignal.timeout(5000)})).status,200);
    const browser=await openBrowser();
    t.after(browser.close);
    const {send,evaluate,wait}=browser;
    const q=s=>"document.querySelector("+JSON.stringify(s)+")";
    async function click(selector) {
        const el=q(selector); await wait(el+" && !"+el+".matches(':disabled')"); await evaluate(el+".click()");
    }
    async function button(label) {
        const el=`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===${JSON.stringify(label)} && !b.matches(':disabled') && b.getClientRects().length)`;
        await wait(el); await evaluate(el+".click()");
    }
    async function verifyWidth(label) {
        for (const width of [320,360,390,412,768,1024,1440,1920]) {
            await send("Emulation.setDeviceMetricsOverride",{width,height:880,deviceScaleFactor:1,mobile:false});
            await evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))");
            if (await evaluate("document.documentElement.scrollWidth > innerWidth")) {
                const overflow = await evaluate("[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>[e.tagName,e.className?.toString().slice(0,70)])");
                assert.fail(label+" overflow at "+width+" "+JSON.stringify(overflow));
            }
        }
        await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
    }
    async function has(value) { await wait("document.body.innerText.includes("+JSON.stringify(value)+")"); }
    async function visit(path) {
        const anchor=`[...document.querySelectorAll('a')].find(a => a.getAttribute('href') === ${JSON.stringify(path)} && a.getClientRects().length)`;
        if (!await evaluate("Boolean("+anchor+")")) await button("More");
        await wait(anchor); await evaluate(anchor+".click()");
        await wait("location.pathname === "+JSON.stringify(path));
    }
    async function fill(selector,value) {
        const el=q(selector); await wait(el+" && !"+el+".matches(':disabled')");
        await evaluate(`Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(${el},${JSON.stringify(value)}); ${el}.dispatchEvent(new Event('input',{bubbles:true}))`);
    }
    t.diagnostic("Temporary database and Chromium ready");
    await send("Page.navigate",{url});
    await fill("input[name=token]","invalid-test-value");
    await button("Unlock");
    await has("Invalid access token");
    await fill("input[name=token]",token);
    await button("Unlock");
    await has("Training overview");
    await verifyWidth("Dashboard");
    if (process.env.GYM_E2E_SCREENSHOT) {
        const {data} = await send("Page.captureScreenshot");
        await writeFile(process.env.GYM_E2E_SCREENSHOT,Buffer.from(data,"base64"));
    }
    await button("More"); await button("Dark");
    assert.equal(await evaluate("document.documentElement.dataset.theme"),"dark");
    await click('dialog a[href="/profile"]');
    await fill('[name=name]',"Test athlete"); await fill('[name=dateOfBirth]',"2000-02-15");
    await fill('[name=height]',"173"); await click('[type=checkbox]'); await click('form [type=submit]');
    await has("Profile saved successfully."); await verifyWidth("Profile");
    await visit("/measurements"); await fill('[name=weight]',"75"); await button("Save Measurement");
    await has("75 kg"); await verifyWidth("Measurements"); await visit("/progress"); await has("Measurement trends"); await verifyWidth("Progress");
    await visit("/"); await button("Skip Workout"); await button("Go back");
    await button("Start Workout"); await wait(q("form.set-editor"));
    await verifyWidth("Workout");
    await click("details.exercise-options summary");
    const alternative = 'select[aria-label="Alternative exercise"]';
    await wait(q(alternative)+"?.options.length > 1 && !"+q(alternative)+".matches(':disabled')");
    const chosen = await evaluate(q(alternative)+".options[1].text");
    await evaluate(`const choice=${q(alternative)}; choice.value = choice.options[1].value; choice.dispatchEvent(new Event("change", {bubbles:true}));`);
    await wait(q(".exercise-heading h3")+".textContent.trim() === "+JSON.stringify(chosen));
    await fill('form.set-editor input[name=weight]',"15");
    await fill('form.set-editor input[name=reps]',"10");
    await fill('form.set-editor:nth-of-type(2) input[name=reps]',"12");
    await button("Complete Set"); await has("Undo Completion"); await button("Pause");
    assert.equal(await evaluate(q('form.set-editor:nth-of-type(2) input[name=reps]')+".value"), "12");
    const paused = await evaluate(q(".timer-line strong")+".textContent");
    await visit("/"); await button("Resume Workout");
    await wait(q(".timer-line strong")+".textContent === "+JSON.stringify(paused));
    await fill('input[name=durationMinutes]',"20"); await button("Add Cardio");
    await has("Update Cardio"); await button("Remove Cardio"); await button("Go back");
    await button("Finish Workout"); await button("Confirm");
    await wait("location.pathname.startsWith('/history/')");
    await has("15"); await verifyWidth("Workout details"); await visit("/exercises"); await has("Total exercises:"); await verifyWidth("Exercises");
    await click('main a[href^="/exercises/"]'); await has("Exercise Progress"); await verifyWidth("Exercise details");
    for (const [path,title] of [["/plans","Workout Plans"],["/calendar","Attendance Summary"],["/history","Workout History"]]) {
        await visit(path); await has(title); await verifyWidth(title);
    }
    await wait("!!navigator.serviceWorker.controller");
    const {errors} = await send("Page.getInstallabilityErrors");
    assert.deepEqual(errors, [], "Chromium installability checks");
    const entries=await evaluate("(async()=>{const c=await caches.open((await caches.keys()).find(k=>k.startsWith('gymtracker-shell-')));return (await c.keys()).map(r=>r.url)})()");
    assert.ok(entries.length>4 && entries.every(e=>!e.includes("/api/")));
    await send("Network.enable");
    await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await send("Page.reload");
    await has("Offline"); await has("Workout History");
    assert.equal(await evaluate("document.documentElement.dataset.theme"),"dark");
});
