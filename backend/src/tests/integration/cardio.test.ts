import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    afterAll,
    vi
} from "vitest";

import { client, userId } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

import {
    CardioType,
    CardioIntensity
} from "../../types/workoutPlan.types.ts";

import {
    testWorkoutPlans
} from "../fixtures/workoutPlan.fixture.ts";

import {
    testWorkoutExercises
} from "../fixtures/workoutExercise.fixture.ts";

import "../setup.ts";



const { default: app } = await import("../../app.ts");

afterAll(() => {
    vi.unstubAllEnvs();
});


// ==========================================
// CARDIO MANAGEMENT
// ==========================================

describe("Cardio API", () => {

    let sessionId: string;
    let cardioPath: string;


    // Reusable cardio fixture
    const validCardio = {
        type: CardioType.TREADMILL,
        intensity: CardioIntensity.MODERATE,
        durationMinutes: 15,
        speed: 6,
        incline: 5,
        distance: 1.5
    };


    // Prepare a fresh workout
    beforeEach(async () => {

        vi.useFakeTimers({ toFake: ["Date"] });

        vi.setSystemTime(
            new Date("2026-12-10T06:00:00Z")
        );

        await Exercise.insertMany(testWorkoutExercises);

        await WorkoutPlan.insertMany(testWorkoutPlans.map(plan => ({ ...plan, userId })));

        const response = await client(app)
            .post("/api/workouts/start")
            .send({});

        expect(response.status).toBe(200);

        sessionId = response.body.data._id;

        cardioPath = `/api/workouts/${sessionId}/cardio`;

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // Helper to add valid cardio
    const addTestCardio = async () => {

        const response = await client(app)
            .post(cardioPath)
            .send(validCardio);

        expect(response.status).toBe(200);

        return response.body.data;

    };

    it("records optional reported calories and retains existing cardio metrics on edits", async () => {
        const api = client(app);
        await api.post(cardioPath).send({ ...validCardio, calorieSource: "equipment" }).expect(400);
        await api.post(cardioPath).send({ ...validCardio, calories: -1 }).expect(400);
        await api.post(cardioPath).send({ ...validCardio, calories: 20, calorieSource: "derived" }).expect(400);

        const added = await api.post(cardioPath).send({
            ...validCardio, calories: 0, calorieSource: "equipment"
        }).expect(200);
        expect(added.body.data.cardio[0]).toMatchObject({ ...validCardio, calories: 0, calorieSource: "equipment" });
        const updated = await api.patch(`${cardioPath}/0`)
            .send({ calories: 28, calorieSource: "user" }).expect(200);
        expect(updated.body.data.cardio[0]).toMatchObject({ ...validCardio, calories: 28, calorieSource: "user" });
        const cleared = await api.patch(`${cardioPath}/0`)
            .send({ calories: null, calorieSource: null }).expect(200);
        expect(cleared.body.data.cardio[0]).toEqual(validCardio);
    });


    // ==========================================
    // ADD CARDIO
    // ==========================================

    it("should add a cardio session", async () => {

        const session = await addTestCardio();

        expect(session.cardio).toHaveLength(1);

        expect(session.cardio[0])
            .toMatchObject(validCardio);

        // Verify database persistence
        const savedSession = await WorkoutSession.findById(
            sessionId
        );

        expect(savedSession?.cardio[0])
            .toMatchObject(validCardio);

    });


    it("should allow multiple cardio sessions", async () => {

        await addTestCardio();

        const response = await client(app)
            .post(cardioPath)
            .send({
                type: CardioType.CYCLING,
                intensity: CardioIntensity.LOW,
                durationMinutes: 10,
                resistance: 3
            });

        expect(response.status).toBe(200);

        expect(response.body.data.cardio)
            .toHaveLength(2);

        expect(response.body.data.cardio[0].type)
            .toBe(CardioType.TREADMILL);

        expect(response.body.data.cardio[1].type)
            .toBe(CardioType.CYCLING);

    });


    // ==========================================
    // UPDATE CARDIO
    // ==========================================

    it("should update cardio duration", async () => {

        await addTestCardio();

        const response = await client(app)
            .patch(`${cardioPath}/0`)
            .send({
                durationMinutes: 20
            });

        expect(response.status).toBe(200);

        expect(response.body.data.cardio[0].durationMinutes)
            .toBe(20);

    });


    it("should preserve existing fields during partial updates", async () => {

        await addTestCardio();

        const response = await client(app)
            .patch(`${cardioPath}/0`)
            .send({
                speed: 8
            });

        expect(response.status).toBe(200);

        expect(response.body.data.cardio[0])
            .toMatchObject({
                ...validCardio,
                speed: 8
            });

    });


    // ==========================================
    // REMOVE CARDIO
    // ==========================================

    it("should remove a cardio session", async () => {

        await addTestCardio();

        const response = await client(app)
            .delete(`${cardioPath}/0`);

        expect(response.status).toBe(200);

        expect(response.body.data.cardio)
            .toHaveLength(0);

        const savedSession = await WorkoutSession.findById(
            sessionId
        );

        expect(savedSession?.cardio).toHaveLength(0);

    });


    it("should preserve remaining cardio sessions after removal", async () => {

        await addTestCardio();

        const second = await client(app)
            .post(cardioPath)
            .send({
                type: CardioType.CYCLING,
                intensity: CardioIntensity.LOW,
                durationMinutes: 10
            });

        expect(second.status).toBe(200);

        const third = await client(app)
            .post(cardioPath)
            .send({
                type: CardioType.WALKING,
                intensity: CardioIntensity.LOW,
                durationMinutes: 5
            });

        expect(third.status).toBe(200);

        // Remove the middle cardio session
        const response = await client(app)
            .delete(`${cardioPath}/1`);

        expect(response.status).toBe(200);

        const cardio = response.body.data.cardio;

        expect(cardio).toHaveLength(2);

        expect(cardio[0].type)
            .toBe(CardioType.TREADMILL);

        expect(cardio[1].type)
            .toBe(CardioType.WALKING);

    });


    // ==========================================
    // INVALID CARDIO DATA
    // ==========================================

    it.each([
        {
            name: "invalid cardio type",
            body: { type: "Invalid" }
        },
        {
            name: "invalid intensity",
            body: { intensity: "Invalid" }
        },
        {
            name: "zero duration",
            body: { durationMinutes: 0 }
        },
        {
            name: "negative duration",
            body: { durationMinutes: -10 }
        },
        {
            name: "negative speed",
            body: { speed: -5 }
        },
        {
            name: "negative distance",
            body: { distance: -2 }
        }
    ])("should reject $name", async ({ body }) => {

        const response = await client(app)
            .post(cardioPath)
            .send({
                ...validCardio,
                ...body
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

        // Invalid cardio must not be saved
        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(session?.cardio).toHaveLength(0);

    });


    // ==========================================
    // INVALID UPDATE
    // ==========================================

    it("should preserve cardio data after an invalid update", async () => {

        await addTestCardio();

        const response = await client(app)
            .patch(`${cardioPath}/0`)
            .send({
                durationMinutes: -10
            });

        expect(response.status).toBe(400);

        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(session?.cardio[0])
            .toMatchObject(validCardio);

    });


    // ==========================================
    // INVALID CARDIO INDEX
    // ==========================================

    it("should reject updating an invalid cardio index", async () => {

        await addTestCardio();

        const response = await client(app)
            .patch(`${cardioPath}/100`)
            .send({
                durationMinutes: 20
            });

        expect([400, 404]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });


    it("should reject removing an invalid cardio index", async () => {

        await addTestCardio();

        const response = await client(app)
            .delete(`${cardioPath}/100`);

        expect([400, 404]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });


    // ==========================================
    // NON-EDITABLE WORKOUT
    // ==========================================

    it("should reject adding cardio to a cancelled workout", async () => {

        const cancelled = await client(app)
            .patch(`/api/workouts/${sessionId}/cancel`)
            .send({});

        expect(cancelled.status).toBe(200);

        const response = await client(app)
            .post(cardioPath)
            .send(validCardio);

        expect([400, 409]).toContain(response.status);
        expect(response.body.success).toBe(false);

    });

});
