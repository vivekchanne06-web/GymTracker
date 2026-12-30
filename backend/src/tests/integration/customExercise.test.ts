import { beforeEach, describe, expect, it } from "vitest";

import {
    client,
    signIn,
    userId
} from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import CustomExercise from "../../models/customExercise.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

import { testExercises } from "../fixtures/exercise.fixture.ts";
import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import { upsertExerciseCatalog } from "../../seeds/upsertExercises.ts";

import { WorkoutStatus } from "../../types/workoutSession.types.ts";
import { TrackingType } from "../../types/exercise.types.ts";

import "../setup.ts";

const { default: app } = await import("../../app.ts");

const path = "/api/custom-exercises";
const programPath = "/api/workout-plans/programs";

const sample = {
    name: "Personal Band Row",
    primaryMuscles: ["Back"],
    secondaryMuscles: ["Biceps"],
    equipment: "Resistance Band",
    exerciseType: "Compound",
    trackingType: "Resistance and Reps",
    category: "Strength",
    movementPattern: "Horizontal Pull",
    difficulty: "Beginner",
    perSide: true,
    instructions: [
        "Brace your torso.",
        "Pull elbows back slowly."
    ],
    alternatives: [] as string[]
};


describe("Exercise library Phase 03", () => {
    beforeEach(async () => {
        await Exercise.insertMany(testExercises);
        await CustomExercise.init();
    });


    it("upserts the expanded seed without changing existing IDs or workout references", async () => {
        const original = (
            await Exercise.findOne({
                slug: "barbell-bench-press"
            }).lean()
        )!;

        const session = await WorkoutSession.create({
            userId,
            workoutPlanId: original._id,
            day: 1,
            split: "Test",
            status: WorkoutStatus.COMPLETED,

            exercises: [
                {
                    exerciseSlug: original.slug,
                    trackingType: original.trackingType,
                    perSide: false,

                    sets: [
                        {
                            setNumber: 1,
                            weight: 30,
                            reps: 10,
                            completed: true
                        }
                    ]
                }
            ]
        });

        await upsertExerciseCatalog();
        await upsertExerciseCatalog();

        const updated = (
            await Exercise.findOne({
                slug: original.slug
            }).lean()
        )!;

        expect(String(updated._id))
            .toBe(String(original._id));

        expect(updated.instructions?.length)
            .toBeGreaterThan(0);

        expect(await Exercise.countDocuments())
            .toBe(exerciseSeed.length);

        expect(
            (
                await WorkoutSession.findById(
                    session._id
                ).lean()
            )?.exercises[0].exerciseSlug
        ).toBe(original.slug);
    });


    it("creates private exercises and filters/paginates only visible records", async () => {
        const a = client(app);
        const b = client(app, await signIn());

        const alt = exerciseSeed.find(
            item => item.slug === "band-row"
        )!;

        await Exercise.create(alt);

        await a.post(path).send({ ...sample, userId: "spoof" }).expect(400);
        const created = (
            await a
                .post(path)
                .send({
                    ...sample,
                    alternatives: [alt.slug]
                })
                .expect(201)
        ).body.data;

        expect(created.slug)
            .toMatch(/^custom-[a-f0-9]{24}$/);

        expect(created).not.toHaveProperty("userId");

        expect(
            (await a.get(path).expect(200)).body.data
        ).toHaveLength(1);

        expect(
            (await b.get(path).expect(200)).body.data
        ).toEqual([]);

        const first = (
            await a
                .get("/api/exercises")
                .query({ limit: 3, page: 1 })
                .expect(200)
        ).body;

        const second = (
            await a
                .get("/api/exercises")
                .query({ limit: 3, page: 2 })
                .expect(200)
        ).body;

        expect(first.pagination).toEqual({
            page: 1,
            limit: 3,
            total: 5,
            totalPages: 2
        });

        expect(
            new Set(
                [...first.data, ...second.data]
                    .map(item => item.slug)
            ).size
        ).toBe(5);

        const filtered = (
            await a
                .get("/api/exercises")
                .query({
                    category: "Strength",
                    movementPattern: "Horizontal Pull"
                })
                .expect(200)
        ).body.data;

        expect(
            filtered.map((item: { slug: string }) => item.slug)
        ).toEqual([alt.slug, created.slug]);

        await b
            .get("/api/exercises/" + created.slug)
            .expect(404);

        await b
            .get("/api/exercises/" + created.slug + "/alternatives")
            .expect(404);

        await b
            .get("/api/exercises/" + created.slug + "/progress")
            .expect(404);

        await b
            .get("/api/exercises/" + created.slug + "/previous")
            .expect(404);

        expect(
            (
                await a
                    .get(
                        "/api/exercises/" +
                        created.slug +
                        "/alternatives"
                    )
                    .expect(200)
            ).body.data[0].slug
        ).toBe(alt.slug);

        await a
            .get("/api/exercises")
            .query({ limit: 0 })
            .expect(400);
    });


    it("rejects invalid metadata, duplicates, cross-user alternatives and unauthorized changes", async () => {
        const a = client(app);
        const b = client(app, await signIn());

        await a
            .post(path)
            .send({
                ...sample,
                primaryMuscles: []
            })
            .expect(400);

        const custom = (
            await a.post(path).send(sample).expect(201)
        ).body.data;

        await a
            .post(path)
            .send({
                ...sample,
                name: "personal band row"
            })
            .expect(409);

        await b
            .post(path)
            .send({
                ...sample,
                alternatives: [custom.slug]
            })
            .expect(400);

        await b.post(path).send(sample).expect(201);

        await b
            .patch(path + "/" + custom._id)
            .send({ name: "Stolen" })
            .expect(404);

        await b
            .delete(path + "/" + custom._id)
            .expect(404);

        await a
            .patch(path + "/" + custom._id)
            .send({
                alternatives: [custom.slug]
            })
            .expect(400);

        const renamed = (
            await a
                .patch(path + "/" + custom._id)
                .send({
                    name: "Renamed row",
                    slug: "attempted-change"
                })
                .expect(200)
        ).body.data;

        expect(renamed).toMatchObject({
            name: "Renamed row",
            slug: custom.slug,
            _id: custom._id
        });
    });


    it("integrates owner exercises with plans and preserves logged sets after rename and archive", async () => {
        const a = client(app);
        const b = client(app, await signIn());

        const custom = (
            await a.post(path).send(sample).expect(201)
        ).body.data;

        const plan = {
            name: "Personal training",

            days: [
                {
                    name: "Full body",
                    muscleGroups: ["Back"],

                    exercises: [
                        {
                            name: "Row",
                            sets: 1,

                            options: [
                                {
                                    exerciseSlug: custom.slug,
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
                mode: "rotation",
                weekdays: [],
                advanceOnSkip: false,
                paused: false
            },

            isDraft: false
        };

        // Another user cannot use the owner's private exercise.
        await b
            .post(programPath)
            .send(plan)
            .expect(400);

        const created = await a
            .post(programPath)
            .send(plan)
            .expect(201);

        await a
            .post(
                `${programPath}/${created.body.data._id}/activate`
            )
            .expect(200);

        await a
            .patch("/api/preferences")
            .send({ restDays: [] })
            .expect(200);

        const started = (
            await a
                .post("/api/workouts/start")
                .expect(200)
        ).body.data;

        const workout = "/api/workouts/" + started._id;

        expect(started.exercises[0]).toMatchObject({
            exerciseSlug: custom.slug,
            exerciseName: sample.name,
            perSide: true
        });

        await a
            .patch(workout + "/exercises/0/sets/1")
            .send({
                reps: 10,
                completed: true
            })
            .expect(400);

        await a
            .patch(workout + "/exercises/0/sets/1")
            .send({
                reps: 10,
                resistance: 2,
                completed: true
            })
            .expect(200);

        await a
            .patch(path + "/" + custom._id)
            .send({ name: "Renamed" })
            .expect(200);

        await a
            .delete(path + "/" + custom._id)
            .expect(200);

        expect(
            (await a.get(path).expect(200)).body.data
        ).toEqual([]);

        await a
            .post(workout + "/exercises")
            .send({
                exerciseSlug: custom.slug
            })
            .expect(404);

        await a
            .patch(workout + "/finish")
            .send({})
            .expect(200);

        const saved = await WorkoutSession.findById(
            started._id
        ).lean();

        expect(saved?.exercises[0]).toMatchObject({
            exerciseName: sample.name,
            exerciseSlug: custom.slug,

            trackingType: TrackingType.RESISTANCE_REPS,

            sets: [
                {
                    setNumber: 1,
                    completed: true,
                    reps: 10,
                    resistance: 2
                }
            ]
        });

        expect(
            (
                await a
                    .get("/api/exercises/" + custom.slug)
                    .expect(200)
            ).body.data.isArchived
        ).toBe(true);

        expect(
            (
                await a
                    .get(
                        "/api/exercises/" +
                        custom.slug +
                        "/previous"
                    )
                    .expect(200)
            ).body.data.sets[0].resistance
        ).toBe(2);

        // Archived exercises cannot be used in new programs.
        await a
            .post(programPath)
            .send(plan)
            .expect(400);
    });


    it("rejects private injection into another user's workout and validates distance tracking", async () => {
        const a = client(app);
        const b = client(app, await signIn());

        const custom = (
            await a.post(path).send(sample).expect(201)
        ).body.data;

        const exercise = exerciseSeed.find(
            item => item.slug === "treadmill-walk"
        )!;

        await Exercise.create(exercise);

        const created = await b
            .post(programPath)
            .send({
                name: "Cardio",

                days: [
                    {
                        name: "Walking",
                        muscleGroups: [],

                        exercises: [
                            {
                                name: "Walk",
                                sets: 1,

                                options: [
                                    {
                                        exerciseSlug: exercise.slug,
                                        minDuration: 60,
                                        maxDuration: 120,
                                        restSeconds: 0
                                    }
                                ]
                            }
                        ]
                    }
                ],

                schedule: {
                    mode: "rotation",
                    weekdays: [],
                    advanceOnSkip: false,
                    paused: false
                },

                isDraft: false
            })
            .expect(201);

        await b
            .post(
                `${programPath}/${created.body.data._id}/activate`
            )
            .expect(200);

        await b
            .patch("/api/preferences")
            .send({ restDays: [] })
            .expect(200);

        const started = (
            await b
                .post("/api/workouts/start")
                .expect(200)
        ).body.data;

        const workout = "/api/workouts/" + started._id;

        await b
            .post(workout + "/exercises")
            .send({
                exerciseSlug: custom.slug
            })
            .expect(404);

        await b
            .patch(workout + "/exercises/0/sets/1")
            .send({
                durationSeconds: 60,
                completed: true
            })
            .expect(400);

        await b
            .patch(workout + "/exercises/0/sets/1")
            .send({
                durationSeconds: 60,
                distance: 0.2,
                completed: true
            })
            .expect(200);

        const saved = await WorkoutSession.findById(
            started._id
        ).lean();

        expect(saved?.exercises[0].sets[0].distance)
            .toBe(0.2);
    });


    it("removes only the deleted account's private exercises", async () => {
        const a = client(app);
        const b = client(app, await signIn());

        const first = (
            await a.post(path).send(sample).expect(201)
        ).body.data;

        const other = (
            await b.post(path).send(sample).expect(201)
        ).body.data;

        await a
            .delete(path + "/" + first._id)
            .expect(200);

        await a
            .delete("/api/account")
            .send({
                confirmation: "DELETE"
            })
            .expect(200);

        expect(
            await CustomExercise.countDocuments({
                userId
            })
        ).toBe(0);

        expect(
            (
                await b
                    .get("/api/exercises/" + other.slug)
                    .expect(200)
            ).body.data.slug
        ).toBe(other.slug);

        expect(
            await Exercise.countDocuments()
        ).toBe(testExercises.length);
    });
});