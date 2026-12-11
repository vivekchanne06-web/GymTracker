import test from "node:test";
import assert from "node:assert/strict";
import {restoreTimer} from "../src/utils/timer.ts";
import {formatDuration, formatWeight, formatMeasurement, formatTimer} from "../src/utils/format.ts";
import {getIndiaDate} from "../src/utils/date.ts";
import {getErrorMessage, isConflictError} from "../src/utils/apiError.ts";
import {readFile} from "node:fs/promises";

test("rest timer restores wall-clock deadlines and paused state", () => {
    const saved = {durationSeconds:60, deadline:61000, remainingMs:null};
    assert.equal(restoreTimer(JSON.stringify(saved),60,16000).remainingMs,45000);
    assert.deepEqual(restoreTimer(JSON.stringify(saved),60,62000),{durationSeconds:60,deadline:null,remainingMs:0});
    const paused = {durationSeconds:90,deadline:null,remainingMs:34500};
    assert.deepEqual(restoreTimer(JSON.stringify(paused),60,999999),paused);
    for (const raw of ["bad","[]","null",null]) assert.equal(restoreTimer(raw,60,0).remainingMs,60000);
});
test("metrics retain zero and distinguish missing measurements", () => {
    assert.equal(formatMeasurement(null),"N/A");
    assert.equal(formatWeight(0),"0 kg");
    assert.equal(formatTimer(59.2),"01:00");
    assert.equal(formatDuration(61),"1h 1m");
});
test("Indian calendar rolls over at local midnight", () => {
    assert.equal(getIndiaDate(new Date("2026-12-12T18:29:59Z")),"2026-12-12");
    assert.equal(getIndiaDate(new Date("2026-12-12T18:30:00Z")),"2026-12-13");
});
test("request errors retain server guidance and classify conflicts", () => {
    const error = {isAxiosError:true,response:{status:409,data:{message:"Refresh workout"}}};
    assert.ok(isConflictError(error));
    assert.equal(getErrorMessage(error),"Refresh workout");
    assert.match(getErrorMessage({isAxiosError:true}),/connection/);
});
test("Android manifest points to actual square icons of each declared size", async () => {
    const m = JSON.parse(await readFile("public/manifest.webmanifest"));
    assert.equal(m.display,"standalone");
    for (const icon of m.icons) {
        const png = await readFile("public"+icon.src);
        assert.equal(icon.sizes,png.readUInt32BE(16)+"x"+png.readUInt32BE(20));
    }
});

test("drafts retain empty and zero entries only for the matching workout revision", async () => {
    const {readWorkoutDraft} = await import("../src/utils/workoutDraft.ts");
    const raw = JSON.stringify({sessionId:"training-a",revision:4,fields:[["row/weight","0"],["row/reps",""],null,["row/bad",2]]});
    assert.deepEqual([...readWorkoutDraft(raw,"training-a",4)], [["row/weight","0"],["row/reps",""]]);
    for (const [data,id,revision] of [[raw,"training-b",4],[raw,"training-a",5],["broken","training-a",4],[null,"training-a",4]]) {
        assert.equal(readWorkoutDraft(data,id,revision).size,0);
    }
});

test("extra exercise selections belong to the current workout", async () => {
    const {readExtraExercise} = await import("../src/utils/workoutDraft.ts");
    const fields = {selectedSlug:"pull-up",sets:4,perSide:true};
    const saved = JSON.stringify({sessionId:"first",...fields});
    assert.deepEqual(readExtraExercise(saved,"first"),fields);
    for (const raw of [saved.replace("first","another"), "broken", null]) {
        assert.deepEqual(readExtraExercise(raw,"first"),{selectedSlug:"",sets:3,perSide:false});
    }
});
