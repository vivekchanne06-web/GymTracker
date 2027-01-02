import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi
} from "vitest";

import { client, deviceCookie, restOnSunday, signIn, userId } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    WorkoutScheduleMode,
    CardioType,
    CardioIntensity
} from "../../types/workoutPlan.types.ts";

import {
    WorkoutStatus,
    WorkoutSkipAction,
    WorkoutStartMode, WorkoutLoadBasis
} from "../../types/workoutSession.types.ts";

import {
    testWorkoutExercises
} from "../fixtures/workoutExercise.fixture.ts";

import "../setup.ts";

const { default: app } = await import("../../app.ts");

const programPath = "/api/workout-plans/programs";
const workoutPath = "/api/workouts";

async function completeFirstSet(id: string) {
    await client(app).patch(`${workoutPath}/${id}/exercises/0/sets/1`)
        .send({ weight: 40, reps: 8, completed: true }).expect(200);
}

async function createActiveProgram() {
    const api = client(app);

    const response = await api
        .post(programPath)
        .send({
            name: "Rotation Program",

            days: [
                {
                    name: "Chest",
                    muscleGroups: ["Chest"],

                    exercises: [
                        {
                            name: "Bench Press",
                            sets: 2,
                            warmupSets: 1,

                            options: [
                                {
                                    exerciseSlug: "barbell-bench-press",
                                    minReps: 8,
                                    maxReps: 12,
                                    restSeconds: 90
                                },
                                {
                                    exerciseSlug: "dumbbell-bench-press",
                                    minReps: 8,
                                    maxReps: 12,
                                    restSeconds: 60
                                }
                            ]
                        }
                    ]
                },

                {
                    name: "Back",
                    muscleGroups: ["Back"],

                    exercises: [
                        {
                            name: "Lat Pulldown",
                            sets: 2,

                            options: [
                                {
                                    exerciseSlug: "lat-pulldown",
                                    minReps: 8,
                                    maxReps: 12,
                                    restSeconds: 90
                                }
                            ]
                        }
                    ]
                }
            ],

            schedule: {
                mode: WorkoutScheduleMode.ROTATION,
                weekdays: [],
                advanceOnSkip: false,
                paused: false
            },

            isDraft: false
        })
        .expect(201);

    const program = response.body.data;

    await api
        .post(`${programPath}/${program._id}/activate`)
        .expect(200);

    return program;
}


describe("V2 Workout Program Sessions", () => {
    beforeEach(async () => {
        await Exercise.insertMany(testWorkoutExercises);

        vi.useFakeTimers({
            toFake: ["Date"]
        });

        vi.setSystemTime(
            new Date("2026-01-05T06:00:00Z")
        );

        await client(app)
            .patch("/api/preferences")
            .send({
                timezone: "Asia/Kolkata",
                restDays: []
            })
            .expect(200);
    });

    afterEach(() => {
        vi.useRealTimers();
    });


    it("replays offline starts, sets and finishes exactly once with owner and revision checks", async () => {
        const api=client(app);
        const program=await createActiveProgram();
        const {plan}=(await api.get(workoutPath+"/preview").expect(200)).body.data;
        const workout="a".repeat(24);
        const meta=()=>({owner:String(userId),workout,at:Date.now(),id:crypto.randomUUID()});
        const sync={...meta(),plan};
        const start=()=>api.post(workoutPath+"/start").set("Idempotency-Key",workout).send({mode:"scheduled",sync});
        await start().expect(200);
        await start().expect(200);
        await api.post(workoutPath+"/start").set("Idempotency-Key","b".repeat(24))
            .send({mode:"freestyle",sync:{...meta(),workout:"b".repeat(24)}}).expect(409);
        const base=workoutPath+"/"+workout;
        const sets=base+"/exercises/0/sets";
        const add={version:0,sync:meta()};
        await Promise.all([api.post(sets).send(add),api.post(sets).send(add)]);
        expect((await api.post(sets).send(add).expect(200)).body.data.exercises[0].sets).toHaveLength(4);
        await api.post(sets).send({...add,version:1}).expect(409);
        await api.post(sets).send({version:1,sync:{...meta(),owner:"other"}}).expect(403);
        const patch={version:1,sync:meta(),weight:45,reps:8,completed:true};
        await api.patch(sets+"/1").send(patch).expect(200);
        await api.patch(sets+"/1").send({...patch,sync:meta()}).expect(409);
        vi.advanceTimersByTime(60000);
        const finish={version:2,sync:meta(),notes:"offline"};
        await api.patch(base+"/finish").send(finish).expect(200);
        await api.patch(base+"/finish").send(finish).expect(200);
        await api.patch(sets+"/1").send({...patch,version:3,sync:meta()}).expect(409);
        expect(await WorkoutSession.countDocuments({userId})).toBe(1);
        const other=client(app,await deviceCookie(userId));
        const result=(await other.get("/api/workout-history/"+workout).expect(200)).body.data;
        expect(result.notes).toBe("offline");
        expect(result.advancesRotation).toBe(true);
        expect(result.__v).toBe(3);
        expect(result.workoutDayId).toBe(program.days[0]._id);
        vi.advanceTimersByTime(86400000);
        const next=(await other.get(workoutPath+"/preview").expect(200)).body.data;
        expect(next.workoutDayId).toBe(program.days[1]._id);
    });

    it("rejects outdated schedules, missing workouts and unavailable exercises",async()=>{
        const api=client(app);
        const program=await createActiveProgram();
        const {plan}=(await api.get(workoutPath+"/preview").expect(200)).body.data;
        await api.patch(programPath+"/"+program._id+"/schedule").send({version:program.version,paused:true}).expect(200);
        const workout="c".repeat(24);
        const sync={owner:String(userId),workout,at:Date.now(),id:crypto.randomUUID(),plan};
        await api.post(workoutPath+"/start").set("Idempotency-Key",workout).send({mode:"scheduled",sync}).expect(409);
        await api.patch(workoutPath+"/"+workout+"/finish").send({version:0,sync}).expect(409);
        await api.post(workoutPath+"/start").set("Idempotency-Key",workout).send({mode:"freestyle",sync}).expect(200);
        await api.post(workoutPath+"/"+workout+"/exercises").send({version:0,exerciseSlug:"archived",sync:{...sync,id:crypto.randomUUID()}}).expect(404);
    });

    it("uses dated scheduling changes and preserves planned set context",async()=>{
        const api=client(app);
        const program=await createActiveProgram();
        const schedule=programPath+"/"+program._id+"/schedule";
        await api.post(workoutPath+"/start").send({mode:"scheduled"}).expect(200);
        const current=(await api.get(workoutPath+"/active/context").expect(200)).body.data;
        expect(current.exercises[0].remainingPlannedSets).toEqual([1,2,3]);
        await api.patch(workoutPath+"/"+current.sessionId+"/cancel").send({}).expect(200);
        vi.setSystemTime(new Date("2026-01-06T06:00:00Z"));
        await api.patch("/api/preferences").send({restDays:[2]}).expect(200);
        vi.setSystemTime(new Date("2026-01-07T06:00:00Z"));
        await api.patch(schedule).send({version:program.version,paused:true}).expect(200);
        const stats=(await api.get("/api/analytics/consistency?from=2026-01-04&to=2026-01-07").expect(200)).body.data.result;
        expect(stats.calendar.map((d:{occurrence:string})=>d.occurrence)).toEqual(["unknown","missed","rest","paused"]);
        expect(stats.adherencePercent).toBeNull();
        expect(stats.scheduled).toBe(1);
        expect((await api.get("/api/analytics/muscle-groups?range=current-week").expect(200)).body.data.result.planCoverage.planned).toHaveLength(2);
    });

    it("snapshots declared increment availability without claiming that equipment was actually used", async () => {
        const api = client(app);
        const original = await createActiveProgram();
        const config = { equipmentContextId: "rack-1", unit: "kg", basis: WorkoutLoadBasis.TOTAL, increment: 2.5, maxLoad: 100, implementCount: null };
        delete original.userId;
        original.days[0].exercises[0].options[0].loadProgression = config;
        const updated = (await api.put(programPath + "/" + original._id).send(original).expect(200)).body.data;
        const session = (await api.post(workoutPath + "/start").expect(200)).body.data;
        expect(session.planVersion).toBe(updated.version);
        expect(session.planSnapshot.day.exercises[0].options[0].loadProgression).toEqual(config);
        expect(session.exercises[0]).not.toHaveProperty("equipmentContextId");
        expect(session.exercises[0].sets.every((s: { weight?: number }) => s.weight === undefined)).toBe(true);
    });

    it("starts a scheduled workout with a snapshot and advances after completion", async () => {
        const api = client(app);
        const program = await createActiveProgram();

        const response = await api
            .post(`${workoutPath}/start`)
            .expect(200);

        const session = response.body.data;

        expect(session.workoutPlanId)
            .toBe(program._id);

        expect(session.workoutDayId)
            .toBe(program.days[0]._id);

        expect(session.planVersion)
            .toBe(program.version);

        expect(session.localDate)
            .toBe("2026-01-05");

        expect(session.timezone)
            .toBe("Asia/Kolkata");

        expect(session.planSnapshot.day._id)
            .toBe(program.days[0]._id);

        expect(session.planSnapshot.exerciseMetadata).toContainEqual(expect.objectContaining({
            exerciseSlug: "dumbbell-bench-press", equipment: "Dumbbell", exerciseType: "Compound"
        }));
        expect(session.exercises[0].sets)
            .toHaveLength(3);

        expect(session.exercises[0].sets[0].isWarmup)
            .toBe(true);
        expect(session.exercises[0].sets[0]).toMatchObject({
            setType: "warm-up", status: "pending", plannedSetNumber: 1
        });

        const replaced = await api
            .patch(
                `${workoutPath}/${session._id}/exercises/0/replace`
            )
            .send({
                newExerciseSlug: "dumbbell-bench-press"
            })
            .expect(200);

        expect(replaced.body.data.exercises[0].exerciseSlug)
            .toBe("dumbbell-bench-press");
        expect(replaced.body.data.exercises[0]).toMatchObject({ equipment: "Dumbbell", exerciseType: "Compound" });
        expect(replaced.body.data.exercises[0].sets[0]).toMatchObject({
            setType: "warm-up", status: "pending", plannedSetNumber: 1
        });

        await api
            .patch(
                `${workoutPath}/${session._id}/exercises/0/sets/2`
            )
            .send({
                weight: 20,
                reps: 10,
                completed: true
            })
            .expect(200);

        await api
            .patch(`${workoutPath}/${session._id}/finish`)
            .send({})
            .expect(200);

        vi.setSystemTime(
            new Date("2026-01-06T06:00:00Z")
        );

        const next = await api
            .post(`${workoutPath}/start`)
            .expect(200);

        expect(next.body.data.workoutDayId)
            .toBe(program.days[1]._id);
    });


    it.each([
        [false, 0],
        [true, 1]
    ])(
        "handles skip rotation advancement: %s",
        async (advanceRotation, expectedDayIndex) => {
            const api = client(app);

            const program = await createActiveProgram();

            const skipped = await api
                .post(`${workoutPath}/skip`)
                .send({
                    reason: "Unavailable",
                    action: WorkoutSkipAction.SKIP,
                    advanceRotation
                })
                .expect(200);

            expect(skipped.body.data.status)
                .toBe(WorkoutStatus.SKIPPED);

            expect(skipped.body.data.advancesRotation)
                .toBe(advanceRotation);

            vi.setSystemTime(
                new Date("2026-01-06T06:00:00Z")
            );

            const started = await api
                .post(`${workoutPath}/start`)
                .expect(200);

            expect(started.body.data.workoutDayId)
                .toBe(program.days[expectedDayIndex]!._id);
        }
    );


    it("reschedules a workout without advancing rotation", async () => {
        const api = client(app);
        const program = await createActiveProgram();

        const skipped = await api
            .post(`${workoutPath}/skip`)
            .send({
                action: WorkoutSkipAction.RESCHEDULE,
                rescheduledTo: "2026-01-07"
            })
            .expect(200);

        expect(skipped.body.data.rescheduledTo)
            .toBe("2026-01-07");

        expect(skipped.body.data.advancesRotation)
            .toBe(false);

        vi.setSystemTime(
            new Date("2026-01-06T06:00:00Z")
        );

        await api
            .post(`${workoutPath}/start`)
            .expect(409);

        vi.setSystemTime(
            new Date("2026-01-07T06:00:00Z")
        );

        const deferred = await api.get("/api/analytics/consistency?from=2026-01-06&to=2026-01-06").expect(200);
        expect(deferred.body.data.result.calendar[0].occurrence).toBe("deferred");
        expect(deferred.body.data.result.scheduled).toBe(0);

        const started = await api
            .post(`${workoutPath}/start`)
            .expect(200);

        expect(started.body.data.workoutDayId)
            .toBe(program.days[0]._id);
    });


    it("supports freestyle cardio-only workouts", async () => {
        const api = client(app);

        const response = await api
            .post(`${workoutPath}/start`)
            .send({
                freestyle: true
            })
            .expect(200);

        const session = response.body.data;

        expect(session.workoutPlanId).toBeFalsy();
        expect(session.planName).toBe("Freestyle");
        expect(session.exercises).toEqual([]);

        await api
            .post(`${workoutPath}/${session._id}/cardio`)
            .send({
                type: CardioType.WALKING,
                intensity: CardioIntensity.MODERATE,
                durationMinutes: 15
            })
            .expect(200);

        const finished = await api
            .patch(`${workoutPath}/${session._id}/finish`)
            .send({})
            .expect(200);

        expect(finished.body.data.status)
            .toBe(WorkoutStatus.COMPLETED);
    });

    it("recovers a paused session on a second device and prevents stale transitions", async () => {
        await createActiveProgram();
        const api = client(app);
        const otherDevice = client(app, await deviceCookie(userId));
        const outsider = client(app, await signIn());
        const started = (await api.post(`${workoutPath}/start`).send({}).expect(200)).body.data;
        const path = `${workoutPath}/${started._id}`;

        await outsider.patch(`${path}/pause`).send({ version: started.__v }).expect(404);
        await otherDevice.patch(`${path}/resume`).send({ version: started.__v }).expect(409);
        await otherDevice.patch(`${path}/pause`).send({ version: "0" }).expect(400);

        vi.setSystemTime(new Date("2026-01-05T06:05:00Z"));
        const paused = (await api.patch(`${path}/pause`).send({ version: started.__v }).expect(200)).body.data;
        expect(paused.pausedAt).toBe("2026-01-05T06:05:00.000Z");
        expect(paused.status).toBe(WorkoutStatus.IN_PROGRESS);
        expect((await otherDevice.get(`${workoutPath}/active`).expect(200)).body.data).toMatchObject({
            _id: started._id, pausedAt: paused.pausedAt
        });
        expect((await otherDevice.post(`${workoutPath}/start`)
            .send({ mode: "freestyle" }).expect(200)).body.data._id).toBe(started._id);
        await otherDevice.post(`${path}/exercises/0/sets`).send({}).expect(409);
        await otherDevice.patch(`${path}/resume`).send({ version: started.__v }).expect(409);

        vi.setSystemTime(new Date("2026-01-05T06:07:00Z"));
        const resumed = (await otherDevice.patch(`${path}/resume`)
            .send({ version: paused.__v }).expect(200)).body.data;
        expect(resumed).toMatchObject({ pausedDurationMs: 120000, resumedAt: "2026-01-05T06:07:00.000Z" });
        expect(resumed.pausedAt).toBeUndefined();
        expect((await api.patch(`${path}/resume`)
            .send({ version: paused.__v }).expect(200)).body.data).toEqual(resumed);
        await api.patch(`${path}/pause`).send({ version: started.__v }).expect(409);
        await completeFirstSet(started._id);
        await api.patch(`${path}/cancel`).send({ version: resumed.__v }).expect(409);
        await api.patch(`${path}/finish`).send({ version: resumed.__v }).expect(409);
        const cancelled = (await api.patch(`${path}/cancel`).send({}).expect(200)).body.data;
        expect(cancelled.cancelledAt).toBe("2026-01-05T06:07:00.000Z");
        expect((await api.patch(`${path}/cancel`).send({}).expect(200)).body.data).toEqual(cancelled);
        await otherDevice.patch(`${path}/finish`).send({}).expect(409);
    });

    it("records a partial finish on its start date and leaves that rotation day due", async () => {
        const program = await createActiveProgram();
        vi.setSystemTime(new Date("2026-01-05T18:29:00Z"));
        const api = client(app);
        const start = (await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(200)).body.data;
        expect(start.localDate).toBe("2026-01-05");
        const path = `${workoutPath}/${start._id}/finish`;
        await api.patch(path).send({ outcome: "partial" }).expect(400);
        await completeFirstSet(start._id);
        vi.setSystemTime(new Date("2026-01-05T18:31:00Z"));
        const results = await Promise.all([
            api.patch(path).send({ outcome: "partial" }),
            client(app, await deviceCookie(userId)).patch(path).send({ outcome: "partial" })
        ]);
        for (const result of results) {
            expect(result.status).toBe(200);
            expect(result.body.data).toMatchObject({
                status: WorkoutStatus.PARTIAL, advancesRotation: false, localDate: "2026-01-05",
                completedAt: "2026-01-05T18:31:00.000Z", __v: start.__v + 2
            });
        }
        await api.patch(path).send({ outcome: "completed" }).expect(409);
        const history = await api.get("/api/workout-history").query({ status: WorkoutStatus.PARTIAL }).expect(200);
        expect(history.body.data.workouts.map((workout: { _id: string }) => workout._id)).toEqual([start._id]);
        const calendar = await api.get("/api/calendar").expect(200);
        expect(calendar.body.data.filter((day: { date: string }) => day.date === start.localDate))
            .toEqual([{ date: "2026-01-05", status: WorkoutStatus.COMPLETED }]);
        const next = await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(200);
        expect(next.body.data).toMatchObject({ workoutDayId: program.days[0]._id, localDate: "2026-01-06" });
    });

    it("allows a planned and an unscheduled workout on the same date without double advancement", async () => {
        const program = await createActiveProgram();
        const api = client(app);
        const options = { mode: "unscheduled", programId: program._id, workoutDayId: program.days[1]._id };
        const outsider = client(app, await signIn());
        await outsider.post(`${workoutPath}/start`).send(options).expect(404);

        const start = (await api.post(`${workoutPath}/start`).send(options).expect(200)).body.data;
        expect(start).toMatchObject({ startMode: WorkoutStartMode.UNSCHEDULED, workoutDayId: program.days[1]._id });
        expect(start.scheduledDate).toBeUndefined();
        await completeFirstSet(start._id);
        await api.patch(`${workoutPath}/${start._id}/finish`).send({}).expect(200);

        const scheduled = (await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(200)).body.data;
        expect(scheduled).toMatchObject({ workoutDayId: program.days[0]._id, scheduledDate: start.localDate });
        await completeFirstSet(scheduled._id);
        await api.patch(`${workoutPath}/${scheduled._id}/finish`).send({}).expect(200);
        await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(409);
        expect(await WorkoutSession.countDocuments({ userId, localDate: start.localDate })).toBe(2);
    });

    it("allows freestyle on a rest day and replays keyed starts after cancellation", async () => {
        await createActiveProgram();
        await restOnSunday();
        vi.setSystemTime(new Date("2026-01-11T06:00:00Z"));
        const api = client(app);
        const second = client(app, await deviceCookie(userId));
        await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(409);
        const starts = await Promise.all([api, second].map(device =>
            device.post(`${workoutPath}/start`).set("Idempotency-Key", "mobile-1").send({ freestyle: true })
        ));
        const start = starts[0]!.body.data;
        for (const response of starts) {
            expect(response.status).toBe(200);
            expect(response.body.data).toMatchObject({ _id: start._id, startMode: WorkoutStartMode.FREESTYLE });
            expect(response.body.data.startRequestKey).toBeUndefined();
            expect(response.body.data.startRequestSignature).toBeUndefined();
        }
        await api.post(`${workoutPath}/start`).set("Idempotency-Key", "mobile-2").send({ freestyle: true }).expect(409);
        await api.patch(`${workoutPath}/${start._id}/cancel`).send({}).expect(200);
        const replay = await second.post(`${workoutPath}/start`)
            .set("Idempotency-Key", "mobile-1").send({ mode: "freestyle" }).expect(200);
        expect(replay.body.data).toMatchObject({ _id: start._id, status: WorkoutStatus.CANCELLED });
        await second.post(`${workoutPath}/start`)
            .set("Idempotency-Key", "mobile-1").send({ mode: "unscheduled" }).expect(409);
        expect(await WorkoutSession.countDocuments({ userId })).toBe(1);
    });

    it("lets only one scheduled start or skip claim the date", async () => {
        await createActiveProgram();
        const api = client(app);
        const second = client(app, await deviceCookie(userId));
        const [start, skip] = await Promise.all([
            api.post(`${workoutPath}/start`).send({ mode: "scheduled" }),
            second.post(`${workoutPath}/skip`).send({ reason: "Schedule change" })
        ]);
        expect([start.status, skip.status].sort()).toEqual([200, 409]);
        expect(await WorkoutSession.countDocuments({ userId, scheduledDate: "2026-01-05" })).toBe(1);
    });

    it("allows unscheduled workouts while an active program is paused", async () => {
        const program = await createActiveProgram();
        const api = client(app);
        await api.patch(`${programPath}/${program._id}/schedule`)
            .send({ version: program.version, paused: true }).expect(200);
        await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(409);
        const response = await api.post(`${workoutPath}/start`).send({ mode: "unscheduled" }).expect(200);
        expect(response.body.data).toMatchObject({ startMode: WorkoutStartMode.UNSCHEDULED, exercises: [] });
        expect(response.body.data.scheduledDate).toBeUndefined();
    });

    it("keeps the stored timezone for legacy training dates and counts a training date once", async () => {
        await createActiveProgram();
        const api = client(app);
        await api.patch("/api/preferences").send({ timezone: "UTC" }).expect(200);
        await WorkoutSession.create([
            { userId, split: "Legacy", day: 1, status: WorkoutStatus.COMPLETED,
                startedAt: new Date("2026-01-04T19:00:00Z"), timezone: "Asia/Kolkata" },
            { userId, split: "Freestyle", day: 1, status: WorkoutStatus.COMPLETED,
                startedAt: new Date("2026-01-05T01:00:00Z"), localDate: "2026-01-05",
                startMode: WorkoutStartMode.FREESTYLE }
        ]);
        const current = (await api.get("/api/workout-plans/schedule/current").expect(200)).body.data;
        expect(current.completedThisWeek).toBe(1);
        const next = (await api.get("/api/workout-plans/schedule/next").expect(200)).body.data;
        expect(next.date).toBe("2026-01-06");
    });

    it("rejects malformed lifecycle requests before storing workout changes", async () => {
        const api = client(app);
        const startPath = `${workoutPath}/start`;
        await api.post(startPath).send([]).expect(400);
        await api.post(startPath).send({ freestyle: "true" }).expect(400);
        await api.post(startPath).send({ mode: "scheduled", freestyle: true }).expect(400);
        await api.post(startPath).send({ mode: "unscheduled", programId: String(userId) }).expect(400);
        await api.post(startPath).set("Idempotency-Key", "contains a space").send({}).expect(400);
        await api.post(startPath).send({ mode: "scheduled" }).expect(409);
        expect(await WorkoutSession.countDocuments({ userId })).toBe(0);

        const started = (await api.post(startPath).send({ mode: "freestyle" }).expect(200)).body.data;
        const path = `${workoutPath}/${started._id}`;
        await api.patch(`${path}/pause`).send({}).expect(400);
        await api.patch(`${path}/finish`).send([]).expect(400);
        await api.patch(`${path}/finish`).send({ notes: { unexpected: true } }).expect(400);
        await api.patch(`${path}/finish`).send({ outcome: "abandoned" }).expect(400);
        expect((await api.get(`${workoutPath}/active`).expect(200)).body.data).toEqual(started);
    });

    it("replays matching skips and lets two users train independently on the same date", async () => {
        await createActiveProgram();
        const api = client(app);
        const other = client(app, await signIn());
        const skipPath = `${workoutPath}/skip`;
        const skipped = (await api.post(skipPath).send({ reason: "Travel" }).expect(200)).body.data;
        expect((await api.post(skipPath).send({ reason: "Travel" }).expect(200)).body.data._id)
            .toBe(skipped._id);
        await api.post(skipPath).send({ reason: "Different reason" }).expect(409);
        await api.post(`${workoutPath}/start`).send({ mode: "scheduled" }).expect(409);

        const [one, two] = await Promise.all([api, other].map(device =>
            device.post(`${workoutPath}/start`).set("Idempotency-Key", "shared-device-key").send({ mode: "freestyle" })
        ));
        expect(one!.status).toBe(200);
        expect(two!.status).toBe(200);
        expect(one!.body.data._id).not.toBe(two!.body.data._id);
        expect((await other.get(`${workoutPath}/active`).expect(200)).body.data._id).toBe(two!.body.data._id);
        await other.patch(`${workoutPath}/${one!.body.data._id}/cancel`).send({}).expect(404);
    });
});
