import {
    describe,
    it,
    expect,
    beforeEach,
    vi
} from "vitest";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";

import {
    upsertExerciseCatalog
} from "../../seeds/upsertExercises.ts";

import {
    listWorkoutTemplates
} from "../../data/workoutTemplates.ts";
import request from "supertest";
import { Types } from "mongoose";

import {
    client,
    signIn,
    userId
} from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import { WorkoutLoadBasis } from "../../types/workoutSession.types.ts";
import Profile from "../../models/profile.model.ts";

import {
    WorkoutProgram
} from "../../models/workoutPlan.model.ts";

import {
    WorkoutScheduleMode
} from "../../types/workoutPlan.types.ts";

import {
    MuscleGroup
} from "../../types/exercise.types.ts";

import {
    testExercises
} from "../fixtures/exercise.fixture.ts";

import "../setup.ts";

const { default: app } = await import("../../app.ts");

const path = "/api/workout-plans/programs";

function programInput() {
    return {
        name: "My Workout Program",

        days: [
            {
                name: "Chest Day",
                split: "Chest",
                muscleGroups: [MuscleGroup.CHEST],

                exercises: [
                    {
                        name: "Bench Press",
                        sets: 3,

                        options: [
                            {
                                exerciseSlug: "barbell-bench-press",
                                minReps: 8,
                                maxReps: 12,
                                restSeconds: 90,
                                perSide: false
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
    };
}


describe("Workout Program API", () => {
    beforeEach(async () => {
        await Exercise.insertMany(testExercises);
        await WorkoutProgram.createIndexes();
    });

    it("rejects unauthenticated requests", async () => {
        await request(app)
            .get(path)
            .expect(401);
    });

    it("creates and retrieves a user-owned program", async () => {
        const api = client(app);

        const response = await api
            .post(path)
            .send({
                ...programInput(),
                userId: new Types.ObjectId().toString()
            })
            .expect(201);

        const program = response.body.data;

        expect(program.name).toBe("My Workout Program");
        expect(program.schemaVersion).toBe(2);
        expect(program.days).toHaveLength(1);
        expect(program.isDraft).toBe(false);

        const stored = await WorkoutProgram.findById(
            program._id
        ).lean();

        expect(String(stored!.userId))
            .toBe(String(userId));

        const listed = await api
            .get(path)
            .expect(200);

        expect(listed.body.data).toHaveLength(1);

        await api
            .get(`${path}/${program._id}`)
            .expect(200);
    });

    it("persists owner-declared load increments, rejects foreign/stale updates and permits clearing", async () => {
        const api = client(app), other = client(app, await signIn());
        const config = { equipmentContextId: "rack-1", unit: "kg", basis: WorkoutLoadBasis.TOTAL, increment: 2.5, maxLoad: 100, implementCount: null };
        const input = programInput();
        const option = input.days[0].exercises[0].options[0];
        Object.assign(option, { loadProgression: config });
        const created = (await api.post(path).send(input).expect(201)).body.data;
        const stored = await WorkoutProgram.findById(created._id).lean();
        expect(stored?.days[0].exercises[0].options[0].loadProgression).toEqual(config);
        expect(created.days[0].exercises[0].options[0].loadProgression).toEqual(config);
        const update = { ...input, version: created.version, days: created.days };
        update.days[0].exercises[0].options[0].loadProgression = { ...config, increment: 5 };
        await other.put(path + "/" + created._id).send(update).expect(404);
        const updated = (await api.put(path + "/" + created._id).send(update).expect(200)).body.data;
        expect(updated.version).toBe(created.version + 1);
        expect(updated.days[0].exercises[0].options[0].loadProgression.increment).toBe(5);
        await api.put(path + "/" + created._id).send(update).expect(409);
        const cleared = { ...update, version: updated.version, days: updated.days };
        cleared.days[0].exercises[0].options[0].loadProgression = null;
        expect((await api.put(path + "/" + created._id).send(cleared).expect(200)).body.data.days[0].exercises[0].options[0]).not.toHaveProperty("loadProgression");
    });

    it("prevents access to another user's program", async () => {
        const owner = client(app);

        const other = client(
            app,
            await signIn()
        );

        const response = await owner
            .post(path)
            .send(programInput())
            .expect(201);

        const program = response.body.data;

        const listed = await other
            .get(path)
            .expect(200);

        expect(listed.body.data).toEqual([]);

        await other
            .get(`${path}/${program._id}`)
            .expect(404);

        await other
            .post(`${path}/${program._id}/activate`)
            .expect(404);

        await other
            .delete(`${path}/${program._id}`)
            .expect(404);
    });

    it("rejects unknown exercise slugs", async () => {
        const input = programInput();

        input.days[0]!.exercises[0]!.options[0]!
            .exerciseSlug = "unknown-exercise";

        await client(app)
            .post(path)
            .send(input)
            .expect(400);
    });

    it("rejects invalid fixed-weekly assignments", async () => {
        const input = {
            ...programInput(),

            schedule: {
                mode: WorkoutScheduleMode.FIXED_WEEKLY,

                weekdays: [
                    {
                        weekday: 1,
                        workoutDayId:
                            new Types.ObjectId().toString()
                    }
                ],

                advanceOnSkip: false,
                paused: false
            }
        };

        await client(app)
            .post(path)
            .send(input)
            .expect(400);
    });

    it("activates and archives a workout program", async () => {
        const api = client(app);

        const response = await api
            .post(path)
            .send(programInput())
            .expect(201);

        const program = response.body.data;

        await api
            .post(`${path}/${program._id}/activate`)
            .expect(200);

        const profile = await Profile.findOne({
            userId
        }).lean();

        expect(String(profile!.activeWorkoutPlanId))
            .toBe(program._id);

        await api
            .delete(`${path}/${program._id}`)
            .expect(200);

        const archived = await WorkoutProgram.findById(
            program._id
        ).lean();

        expect(archived!.isArchived).toBe(true);

        const updatedProfile = await Profile.findOne({
            userId
        }).lean();

        expect(updatedProfile?.activeWorkoutPlanId)
            .toBeFalsy();
    });

    it("duplicates a program with independent day identifiers", async () => {
        const api = client(app);

        const response = await api
            .post(path)
            .send(programInput())
            .expect(201);

        const original = response.body.data;

        const duplicated = await api
            .post(`${path}/${original._id}/duplicate`)
            .send({
                name: "Copied Program"
            })
            .expect(201);

        const copy = duplicated.body.data;

        expect(copy._id).not.toBe(original._id);

        expect(copy.days[0]._id)
            .not.toBe(original.days[0]._id);

        expect(copy.days[0].exercises)
            .toEqual(original.days[0].exercises);
    });

    it("returns the available workout templates", async () => {
        const response = await client(app)
            .get("/api/workout-templates")
            .expect(200);

        expect(response.body.data).toHaveLength(11);
    });

    it("rejects retired legacy workout plan writes", async () => {
        await client(app)
            .put("/api/workout-plans/1")
            .send({})
            .expect(410);

        await client(app)
            .delete("/api/workout-plans/1")
            .expect(410);
    });
});

describe("Workout Program API — Extended Coverage", () => {
    beforeEach(async () => {
        await Exercise.insertMany(testExercises);
        await WorkoutProgram.createIndexes();
    });


    it("updates a program and rejects stale versions", async () => {
        const api = client(app);

        const created = (
            await api
                .post(path)
                .send(programInput())
                .expect(201)
        ).body.data;

        const url = `${path}/${created._id}`;

        const input = {
            ...programInput(),
            name: "Updated Program",
            days: created.days,
            version: created.version
        };

        const updated = (
            await api
                .put(url)
                .send(input)
                .expect(200)
        ).body.data;

        expect(updated.name).toBe("Updated Program");

        expect(updated.version)
            .toBe(created.version + 1);

        expect(updated.days[0]._id)
            .toBe(created.days[0]._id);

        await api
            .put(url)
            .send(input)
            .expect(409);

        await api
            .put(url)
            .send({
                ...input,
                version: -1
            })
            .expect(400);

        await api
            .put(url)
            .send({
                ...input,
                version: "invalid"
            })
            .expect(400);

        await api
            .put(url)
            .send({
                ...input,
                version: updated.version,
                isDraft: true
            })
            .expect(400);

        const other = client(app, await signIn());

        await other
            .put(url)
            .send({
                ...input,
                version: updated.version
            })
            .expect(404);
    });


    it("creates a draft and publishes it before activation", async () => {
        const api = client(app);

        const draft = (
            await api
                .post(path)
                .send({
                    ...programInput(),
                    days: [],
                    isDraft: true
                })
                .expect(201)
        ).body.data;

        expect(draft.isDraft).toBe(true);

        expect(draft.days).toEqual([]);

        await api
            .post(`${path}/${draft._id}/activate`)
            .expect(400);

        const published = (
            await api
                .put(`${path}/${draft._id}`)
                .send({
                    ...programInput(),
                    version: draft.version
                })
                .expect(200)
        ).body.data;

        expect(published.isDraft).toBe(false);

        await api
            .post(`${path}/${draft._id}/activate`)
            .expect(200);
    });


    it("retains archived exercise references only in existing workout days", async () => {
        const api = client(app);

        const original = (
            await api
                .post(path)
                .send(programInput())
                .expect(201)
        ).body.data;

        await Exercise.updateOne(
            {
                slug: "barbell-bench-press"
            },
            {
                $set: {
                    isActive: false
                }
            }
        );

        await api
            .put(`${path}/${original._id}`)
            .send({
                ...programInput(),
                name: "Updated Existing Program",
                days: original.days,
                version: original.version
            })
            .expect(200);

        await api
            .post(path)
            .send(programInput())
            .expect(400);
    });


    it("blocks program lifecycle changes during an active workout", async () => {
        const api = client(app);

        const first = (
            await api
                .post(path)
                .send(programInput())
                .expect(201)
        ).body.data;

        const second = (
            await api
                .post(path)
                .send({
                    ...programInput(),
                    name: "Second Program"
                })
                .expect(201)
        ).body.data;

        await api
            .patch("/api/preferences")
            .send({
                restDays: []
            })
            .expect(200);

        await api
            .post(`${path}/${first._id}/activate`)
            .expect(200);

        const session = (
            await api
                .post("/api/workouts/start")
                .expect(200)
        ).body.data;

        await api
            .post(`${path}/${first._id}/deactivate`)
            .expect(409);

        await api
            .post(`${path}/${second._id}/activate`)
            .expect(409);

        await api
            .delete(`${path}/${first._id}`)
            .expect(409);

        await api
            .patch(`/api/workouts/${session._id}/cancel`)
            .expect(200);

        const deactivated = await api
            .post(`${path}/${first._id}/deactivate`)
            .expect(200);

        expect(deactivated.body.data.deactivated)
            .toBe(true);

        const repeated = await api
            .post(`${path}/${first._id}/deactivate`)
            .expect(200);

        expect(repeated.body.data.deactivated)
            .toBe(false);

        const profile = await Profile.findOne({
            userId
        }).lean();

        expect(profile?.activeWorkoutPlanId)
            .toBeFalsy();
    });


    it("filters archived programs and handles repeated archiving", async () => {
        const api = client(app);

        const created = (
            await api
                .post(path)
                .send(programInput())
                .expect(201)
        ).body.data;

        const url = `${path}/${created._id}`;

        await api.delete(url).expect(200);
        await api.delete(url).expect(200);

        const active = await api
            .get(path)
            .query({
                includeArchived: "false"
            })
            .expect(200);

        expect(active.body.data).toEqual([]);

        const archived = await api
            .get(path)
            .query({
                includeArchived: "true"
            })
            .expect(200);

        expect(archived.body.data)
            .toHaveLength(1);

        expect(archived.body.data[0].isArchived)
            .toBe(true);

        await api
            .get(path)
            .query({
                includeArchived: "invalid"
            })
            .expect(400);

        await api
            .post(`${url}/activate`)
            .expect(400);

        await api
            .put(url)
            .send({
                ...programInput(),
                version: created.version
            })
            .expect(404);
    });


    it("updates fixed-weekly scheduling and supports pause and resume", async () => {
        vi.useFakeTimers({
            toFake: ["Date"]
        });

        try {
            vi.setSystemTime(
                new Date("2026-01-05T06:00:00Z")
            );

            const api = client(app);

            await api
                .patch("/api/preferences")
                .send({
                    timezone: "Asia/Kolkata",
                    restDays: []
                })
                .expect(200);

            const created = (
                await api
                    .post(path)
                    .send(programInput())
                    .expect(201)
            ).body.data;

            await api
                .post(`${path}/${created._id}/activate`)
                .expect(200);

            const schedulePath =
                `${path}/${created._id}/schedule`;

            const updated = (
                await api
                    .patch(schedulePath)
                    .send({
                        version: created.version,

                        mode: WorkoutScheduleMode.FIXED_WEEKLY,

                        weekdays: [
                            {
                                weekday: 3,
                                workoutDayId:
                                    created.days[0]._id
                            }
                        ]
                    })
                    .expect(200)
            ).body.data;

            expect(updated.schedule.mode)
                .toBe(WorkoutScheduleMode.FIXED_WEEKLY);

            const current = await api
                .get("/api/workout-plans/schedule/current")
                .expect(200);

            expect(current.body.data.status)
                .toBe("rest");

            const next = await api
                .get("/api/workout-plans/schedule/next")
                .expect(200);

            expect(next.body.data.date)
                .toBe("2026-01-07");

            expect(next.body.data.day._id)
                .toBe(created.days[0]._id);

            // Backward-compatible read endpoints.
            const visible = await api
                .get("/api/workout-plans")
                .expect(200);

            expect(visible.body.data)
                .toHaveLength(1);

            expect(visible.body.data[0]._id)
                .toBe(created.days[0]._id);

            const nextPlan = await api
                .get("/api/workout-plans/next")
                .expect(200);

            expect(nextPlan.body.data._id)
                .toBe(created.days[0]._id);

            await api
                .patch(schedulePath)
                .send({
                    version: created.version,
                    paused: true
                })
                .expect(409);

            await api
                .patch(schedulePath)
                .send({
                    paused: true
                })
                .expect(400);

            const paused = (
                await api
                    .patch(schedulePath)
                    .send({
                        version: updated.version,
                        paused: true
                    })
                    .expect(200)
            ).body.data;

            expect(paused.schedule.paused)
                .toBe(true);

            const pausedSchedule = await api
                .get("/api/workout-plans/schedule/current")
                .expect(200);

            expect(pausedSchedule.body.data.status)
                .toBe("paused");

            await api
                .patch(schedulePath)
                .send({
                    version: paused.version,
                    paused: false
                })
                .expect(200);

            vi.setSystemTime(
                new Date("2026-01-07T06:00:00Z")
            );

            const resumed = await api
                .get("/api/workout-plans/schedule/current")
                .expect(200);

            expect(resumed.body.data.status)
                .toBe("workout");

            expect(resumed.body.data.day._id)
                .toBe(created.days[0]._id);

        } finally {
            vi.useRealTimers();
        }
    });


    it("duplicates fixed-weekly assignments using new workout day IDs", async () => {
        const api = client(app);

        const dayId = new Types.ObjectId().toString();

        const original = (
            await api
                .post(path)
                .send({
                    ...programInput(),

                    days: [
                        {
                            ...programInput().days[0],
                            _id: dayId
                        }
                    ],

                    schedule: {
                        mode: WorkoutScheduleMode.FIXED_WEEKLY,

                        weekdays: [
                            {
                                weekday: 1,
                                workoutDayId: dayId
                            }
                        ],

                        paused: true,
                        advanceOnSkip: false
                    }
                })
                .expect(201)
        ).body.data;

        const copy = (
            await api
                .post(`${path}/${original._id}/duplicate`)
                .send({})
                .expect(201)
        ).body.data;

        expect(copy.name)
            .toBe(`${original.name} (Copy)`);

        expect(copy.schedule.paused)
            .toBe(false);

        expect(copy.days[0]._id)
            .not.toBe(original.days[0]._id);

        expect(copy.schedule.weekdays[0].workoutDayId)
            .toBe(copy.days[0]._id);

        await api
            .post(`${path}/${original._id}/duplicate`)
            .send({
                name: 123
            })
            .expect(400);
    });


    it("retrieves and copies a workout template", async () => {
        const api = client(app);

        await upsertExerciseCatalog();

        const template = listWorkoutTemplates().find(
            item => item.days.length > 0
        )!;

        const detail = await api
            .get(`/api/workout-templates/${template.id}`)
            .expect(200);

        expect(detail.body.data.id)
            .toBe(template.id);

        const copied = (
            await api
                .post(
                    `/api/workout-templates/${template.id}/copy`
                )
                .send({
                    name: "Personal Template"
                })
                .expect(201)
        ).body.data;

        expect(copied.name)
            .toBe("Personal Template");

        expect(copied.source)
            .toBe("template");

        expect(copied.templateId)
            .toBe(template.id);

        expect(copied.templateVersion)
            .toBe(template.version);

        expect(copied.days)
            .toHaveLength(template.days.length);

        await api
            .get("/api/workout-templates/unknown")
            .expect(404);

        await api
            .post("/api/workout-templates/unknown/copy")
            .send({})
            .expect(404);

        await api
            .post(
                `/api/workout-templates/${template.id}/copy`
            )
            .send({
                name: 123
            })
            .expect(400);
    });


    it.each([
        [
            "barbell-bench-press",
            { minDuration: 30, maxDuration: 60 }
        ],
        [
            "barbell-bench-press",
            { targetDistance: 10 }
        ],
        [
            "barbell-bench-press",
            { targetResistance: 5 }
        ],
        [
            "treadmill-walk",
            { minReps: 8, maxReps: 12 }
        ],
        [
            "treadmill-walk",
            { targetWeight: 10 }
        ]
    ])(
        "rejects incompatible tracking targets for %s",
        async (slug, targets) => {
            if (slug === "treadmill-walk") {
                await Exercise.create(
                    exerciseSeed.find(
                        item => item.slug === slug
                    )!
                );
            }

            const input = programInput();

            await client(app)
                .post(path)
                .send({
                    ...input,

                    days: [
                        {
                            ...input.days[0],

                            exercises: [
                                {
                                    name: "Tracking Test",
                                    sets: 1,

                                    options: [
                                        {
                                            exerciseSlug: slug,
                                            restSeconds: 60,
                                            ...targets
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                })
                .expect(400);
        }
    );


    it("rejects invalid program identifiers", async () => {
        const api = client(app);

        await api
            .get(`${path}/invalid-id`)
            .expect(400);

        await api
            .put(`${path}/invalid-id`)
            .send({
                ...programInput(),
                version: 0
            })
            .expect(400);

        await api
            .patch(`${path}/invalid-id/schedule`)
            .send({
                version: 0,
                paused: true
            })
            .expect(400);

        await api
            .delete(`${path}/invalid-id`)
            .expect(400);
    });
});