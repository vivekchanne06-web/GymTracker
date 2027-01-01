import { exerciseSeed } from "../../seeds/exercise.seed.ts";
import {
    describe,
    it,
    expect,
    beforeEach,
    afterAll,
    vi
} from "vitest";

import { client } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";

import { testExercises } from "../fixtures/exercise.fixture.ts";

// Register database lifecycle hooks
import "../setup.ts";

// Disable authentication for these tests

const { default: app } = await import("../../app.ts");

afterAll(() => {
    vi.unstubAllEnvs();
});


describe("Exercise API", () => {

    // Seed exercises before every test
    beforeEach(async () => {

        await Exercise.insertMany(testExercises);

    });


    it("paginates the complete catalog and combines aliases with equipment", async () => {
        await Exercise.deleteMany({});
        await Exercise.insertMany(exerciseSeed);
        const agent = client(app);
        const first = (await agent.get("/api/exercises").expect(200)).body;
        const second = (await agent.get("/api/exercises?page=2").expect(200)).body;
        expect(first.pagination.total).toBe(288);
        expect(first.data.length).toBe(200);
        expect(new Set([...first.data, ...second.data].map(x => x.slug)).size).toBe(288);
        const found = (await agent.get("/api/exercises").query({ search: "rdl smith", equipment: "Smith Machine" }).expect(200)).body;
        expect(found.data.map((x: { slug: string }) => x.slug)).toEqual(["smith-machine-romanian-deadlift"]);
    });

    // Get all exercises
    it("should return all exercises", async () => {

        const response = await client(app)
            .get("/api/exercises");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveLength(3);

    });


    // Search exercises
    it("should search exercises by name", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({ search: "BENCH" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

    });


    // Filter primary muscles
    it("should filter exercises by primary muscle", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({ muscleGroup: "Chest" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

    });


    // Filter secondary muscles
    it("should filter exercises by secondary muscle", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({ muscleGroup: "Triceps" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

    });


    // Filter equipment
    it("should filter exercises by equipment", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({ equipment: "Dumbbell" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);

        expect(response.body.data[0].slug)
            .toBe("dumbbell-bench-press");

    });


    // Multiple filters
    it("should support multiple filters", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({
                muscleGroup: "Chest",
                equipment: "Barbell"
            });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);

        expect(response.body.data[0].slug)
            .toBe("barbell-bench-press");

    });


    // Get individual exercise
    it("should return an exercise by slug", async () => {

        const response = await client(app)
            .get("/api/exercises/barbell-bench-press");

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            name: "Barbell Bench Press",
            slug: "barbell-bench-press",
            equipment: "Barbell"
        });

    });


    // Exercise not found
    it("should return 404 for an unknown exercise", async () => {

        const response = await client(app)
            .get("/api/exercises/unknown-exercise");

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    // Invalid filters
    it("should reject invalid exercise filters", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({ muscleGroup: "Invalid" });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });


    // Search with special characters
    it("should safely handle regex special characters", async () => {

        const response = await client(app)
            .get("/api/exercises")
            .query({ search: "[" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(0);

    });

});