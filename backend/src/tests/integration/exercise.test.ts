import {
    describe,
    it,
    expect,
    beforeEach,
    afterAll,
    vi
} from "vitest";

import request from "supertest";

import Exercise from "../../models/exercise.model.ts";

import { testExercises } from "../fixtures/exercise.fixture.ts";

// Register database lifecycle hooks
import "../setup.ts";

// Disable authentication for these tests
vi.stubEnv("GYM_AUTH_DISABLED", "true");

const { default: app } = await import("../../app.ts");

afterAll(() => {
    vi.unstubAllEnvs();
});


describe("Exercise API", () => {

    // Seed exercises before every test
    beforeEach(async () => {

        await Exercise.insertMany(testExercises);

    });


    // Get all exercises
    it("should return all exercises", async () => {

        const response = await request(app)
            .get("/api/exercises");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveLength(3);

    });


    // Search exercises
    it("should search exercises by name", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .query({ search: "BENCH" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

    });


    // Filter primary muscles
    it("should filter exercises by primary muscle", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .query({ muscleGroup: "Chest" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

    });


    // Filter secondary muscles
    it("should filter exercises by secondary muscle", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .query({ muscleGroup: "Triceps" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

    });


    // Filter equipment
    it("should filter exercises by equipment", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .query({ equipment: "Dumbbell" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);

        expect(response.body.data[0].slug)
            .toBe("dumbbell-bench-press");

    });


    // Multiple filters
    it("should support multiple filters", async () => {

        const response = await request(app)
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

        const response = await request(app)
            .get("/api/exercises/barbell-bench-press");

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            name: "Barbell Bench Press",
            slug: "barbell-bench-press",
            equipment: "Barbell"
        });

    });


    // Get alternative exercises
    it("should return alternative exercises by slug", async () => {

        const response = await request(app)
            .get("/api/exercises/barbell-bench-press/alternatives");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].slug)
            .toBe("dumbbell-bench-press");

    });


    // Exercise not found
    it("should return 404 for an unknown exercise", async () => {

        const response = await request(app)
            .get("/api/exercises/unknown-exercise");

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    // Invalid filters
    it("should reject invalid exercise filters", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .query({ muscleGroup: "Invalid" });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });


    // Search with special characters
    it("should safely handle regex special characters", async () => {

        const response = await request(app)
            .get("/api/exercises")
            .query({ search: "[" });

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(0);

    });

});