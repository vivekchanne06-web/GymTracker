import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    afterAll,
    vi
} from "vitest";

import { client, signIn, userId } from "../fixtures/session.fixture.ts";

import Exercise from "../../models/exercise.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import WorkoutSession from "../../models/workoutSession.model.ts";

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
// WORKOUT SET MANAGEMENT
// ==========================================

describe("Workout Set API", () => {

    let sessionId: string;
    let exercisePath: string;


    // Prepare a new workout before every test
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

        exercisePath =
            `/api/workouts/${sessionId}/exercises/0`;

    });


    afterEach(() => {
        vi.useRealTimers();
    });


    // ==========================================
    // UPDATE SET
    // ==========================================

    it("should update weight and repetitions", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                reps: 10
            });

        expect(response.status).toBe(200);

        const set = response.body.data.exercises[0].sets[0];

        expect(set).toMatchObject({
            weight: 45,
            reps: 10,
            completed: false
        });

    });


    it("should mark a set as completed", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                reps: 10,
                completed: true
            });

        expect(response.status).toBe(200);

        // Verify actual database persistence
        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(session?.exercises[0].sets[0])
            .toMatchObject({
                weight: 45,
                reps: 10,
                completed: true
            });

    });


    it("should allow repetitions beyond recommended range", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 40,
                reps: 20,
                completed: true
            });

        expect(response.status).toBe(200);

        expect(
            response.body.data.exercises[0].sets[0].reps
        ).toBe(20);

    });


    it("should allow zero weight", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 0,
                reps: 10,
                completed: true
            });

        expect(response.status).toBe(200);

        expect(
            response.body.data.exercises[0].sets[0].weight
        ).toBe(0);

    });


    // ==========================================
    // INVALID SET DATA
    // ==========================================

    it.each([
        {
            name: "negative weight",
            body: { weight: -10 }
        },
        {
            name: "negative repetitions",
            body: { reps: -5 }
        },
        {
            name: "decimal repetitions",
            body: { reps: 2.5 }
        },
        {
            name: "string weight",
            body: { weight: "45" }
        },
        {
            name: "invalid completed value",
            body: { completed: "true" }
        }
    ])("should reject $name", async ({ body }) => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send(body);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });


    it("should reject completion without repetitions", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                completed: true
            });

        expect(response.status).toBe(400);

        const session = await WorkoutSession.findById(
            sessionId
        );

        expect(
            session?.exercises[0].sets[0].completed
        ).toBe(false);

    });


    it("should reject completion with zero repetitions", async () => {

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 45,
                reps: 0,
                completed: true
            });

        expect(response.status).toBe(400);

    });


    it.each([0, -1, 100])(
        "should reject invalid set number %s",
        async (setNumber) => {

            const response = await client(app)
                .patch(
                    `${exercisePath}/sets/${setNumber}`
                )
                .send({ weight: 45 });

            expect([400, 404])
                .toContain(response.status);

            expect(response.body.success).toBe(false);

        }
    );


    // ==========================================
    // ADD SET
    // ==========================================

    it("should add a new empty set", async () => {

        const response = await client(app)
            .post(`${exercisePath}/sets`);

        expect(response.status).toBe(200);

        const sets =
            response.body.data.exercises[0].sets;

        expect(sets).toHaveLength(4);

        expect(sets[3]).toMatchObject({
            setNumber: 4,
            completed: false
        });

    });


    // ==========================================
    // REMOVE SET
    // ==========================================

    it("should remove a set", async () => {

        const response = await client(app)
            .delete(`${exercisePath}/sets/3`);

        expect(response.status).toBe(200);

        expect(
            response.body.data.exercises[0].sets
        ).toHaveLength(2);

    });


    it("should renumber sets after removing a middle set", async () => {

        const response = await client(app)
            .delete(`${exercisePath}/sets/2`);

        expect(response.status).toBe(200);

        const sets =
            response.body.data.exercises[0].sets;

        expect(
            sets.map(
                (set: { setNumber: number }) => set.setNumber
            )
        ).toEqual([1, 2]);

    });


    // ==========================================
    // MAXIMUM SET LIMIT
    // ==========================================

    it("should reject adding more than 30 sets", async () => {

        const session = await WorkoutSession.findById(
            sessionId
        );

        if (!session) {
            throw new Error("Test workout not found");
        }

        // Prepare a workout with exactly 30 sets
        session.exercises[0].sets = Array.from(
            { length: 30 },
            (_, index) => ({
                setNumber: index + 1,
                completed: false
            })
        );

        session.markModified("exercises");

        await session.save();

        const response = await client(app)
            .post(`${exercisePath}/sets`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

        // Verify failed request did not modify the data
        const savedSession = await WorkoutSession.findById(
            sessionId
        );

        expect(savedSession?.exercises[0].sets)
            .toHaveLength(30);

    });


    // ==========================================
    // NON-EDITABLE WORKOUT
    // ==========================================

    it("should reject set updates on a cancelled workout", async () => {

        const cancelled = await client(app)
            .patch(`/api/workouts/${sessionId}/cancel`)
            .send({});

        expect(cancelled.status).toBe(200);

        const response = await client(app)
            .patch(`${exercisePath}/sets/1`)
            .send({
                weight: 50,
                reps: 10
            });

        expect([400, 409]).toContain(response.status);

        expect(response.body.success).toBe(false);

    });

    it("keeps set identities and original targets when users add, move, edit and remove sets", async () => {
        const api = client(app);
        const before = (await api.get("/api/workouts/active").expect(200)).body.data;
        const original = before.exercises[0].sets;
        expect(original.map((set: { plannedSetNumber: number }) => set.plannedSetNumber)).toEqual([1, 2, 3]);
        expect(before.planSnapshot.day.exercises[0]).toMatchObject({
            sets: 3, options: [expect.objectContaining({ minReps: 6, maxReps: 10 }), expect.anything()]
        });

        const added = (await api.post(`${exercisePath}/sets`)
            .send({ version: before.__v, setType: "drop", weight: 25 }).expect(200)).body.data;
        const extra = added.exercises[0].sets[3];
        expect(extra).toMatchObject({ setType: "drop", status: "pending", weight: 25 });
        expect(extra).not.toHaveProperty("plannedSetNumber");

        const moved = (await api.patch(`${exercisePath}/sets/reorder`)
            .send({ version: added.__v, fromSetNumber: 4, toSetNumber: 1 }).expect(200)).body.data;
        expect(moved.exercises[0].sets).toMatchObject([
            { setId: extra.setId, setNumber: 1 },
            { setId: original[0].setId, setNumber: 2, plannedSetNumber: 1 },
            { setId: original[1].setId, setNumber: 3, plannedSetNumber: 2 },
            { setId: original[2].setId, setNumber: 4, plannedSetNumber: 3 }
        ]);
        await api.patch(`${exercisePath}/sets/1`).send({ version: added.__v, reps: 99 }).expect(409);
        const edited = (await api.patch(`${exercisePath}/sets/${original[0].setId}`)
            .send({ version: moved.__v, reps: 14, weight: 40, status: "completed" }).expect(200)).body.data;
        expect(edited.exercises[0].sets[1]).toMatchObject({ plannedSetNumber: 1, reps: 14, weight: 40 });

        const reduced = (await api.delete(`${exercisePath}/sets/${original[1].setId}`)
            .send({ version: edited.__v }).expect(200)).body.data;
        expect(reduced.exercises[0].sets).toMatchObject([
            { setId: extra.setId, setNumber: 1 },
            { setId: original[0].setId, setNumber: 2, plannedSetNumber: 1 },
            { setId: original[2].setId, setNumber: 3, plannedSetNumber: 3 }
        ]);
        expect(reduced.planSnapshot).toEqual(before.planSnapshot);
        await api.delete(`${exercisePath}/sets/${original[1].setId}`)
            .send({ version: reduced.__v }).expect(404);
        expect((await WorkoutPlan.findById(before.workoutPlanId).lean())?.exercises[0].sets).toBe(3);
    });

    it("records effort, rest and completion times while preserving legacy completion writes", async () => {
        const api = client(app);
        const fields = {
            weight: 40, reps: 8, status: "completed", setType: "back-off",
            rpe: 7.5, rir: 2, actualRestSeconds: 45.5, notes: " Controlled tempo "
        };
        const path = `${exercisePath}/sets/1`;
        const first = await api.patch(path).send(fields).expect(200);
        expect(first.body.data.exercises[0].sets[0]).toMatchObject({
            ...fields, notes: "Controlled tempo", completed: true, completedAt: "2026-12-10T06:00:00.000Z"
        });

        vi.setSystemTime(new Date("2026-12-10T06:03:00Z"));
        const repeat = await api.patch(path).send({ completed: true, rpe: 8 }).expect(200);
        expect(repeat.body.data.exercises[0].sets[0]).toMatchObject({
            status: "completed", rpe: 8, completedAt: "2026-12-10T06:00:00.000Z"
        });

        const incomplete = await api.patch(path).send({ status: "incomplete" }).expect(200);
        expect(incomplete.body.data.exercises[0].sets[0]).toMatchObject({ completed: false, reps: 8, status: "incomplete" });
        expect(incomplete.body.data.exercises[0].sets[0]).not.toHaveProperty("completedAt");
        const skipped = await api.patch(path).send({ status: "skipped", completed: false }).expect(200);
        expect(skipped.body.data.exercises[0].sets[0]).toMatchObject({ completed: false, status: "skipped" });
        const legacyDraft = await api.patch(path).send({ completed: false }).expect(200);
        expect(legacyDraft.body.data.exercises[0].sets[0].status).toBe("skipped");
        await api.patch(`/api/workouts/${sessionId}/finish`).send({}).expect(400);

        const recompleted = await api.patch(path)
            .send({ completed: true, rpe: null, rir: null, actualRestSeconds: null, notes: null }).expect(200);
        const set = recompleted.body.data.exercises[0].sets[0];
        expect(set).toMatchObject({ completed: true, status: "completed", completedAt: "2026-12-10T06:03:00.000Z" });
        for (const field of ["rpe", "rir", "actualRestSeconds", "notes"]) expect(set).not.toHaveProperty(field);
        const undone = await api.patch(path).send({ completed: false }).expect(200);
        expect(undone.body.data.exercises[0].sets[0]).toMatchObject({ completed: false, status: "pending" });
        expect(undone.body.data.exercises[0].sets[0]).not.toHaveProperty("completedAt");
    });

    it("accepts each set type and copies logged details into previous performance", async () => {
        const api = client(app);
        const add = `${exercisePath}/sets`;
        await api.post(add).send({ status: "completed", reps: 5 }).expect(400);
        for (const setType of ["warm-up", "working", "drop", "back-off", "failure"]) {
            const { body } = await api.post(add).send({
                setType, status: "completed", weight: 20, reps: 5, rir: 0, actualRestSeconds: 0, notes: "Logged"
            }).expect(200);
            expect(body.data.exercises[0].sets.at(-1)).toMatchObject({
                setType, status: "completed", isWarmup: setType === "warm-up"
            });
        }
        await api.patch(`/api/workouts/${sessionId}/finish`).send({}).expect(200);
        const { body } = await api.get("/api/exercises/barbell-bench-press/previous").expect(200);
        expect(body.data.totalSets).toBe(5);
        expect(body.data.sets[0]).toMatchObject({
            setType: "warm-up", rir: 0, actualRestSeconds: 0, notes: "Logged", completedAt: "2026-12-10T06:00:00.000Z"
        });
    });

    it("rejects invalid set metadata and keeps server-assigned fields read-only", async () => {
        const api = client(app);
        const path = `${exercisePath}/sets/1`;
        for (const fields of [
            { setType: "sprint" }, { status: "done" }, { rpe: -1 }, { rpe: 10.5 }, { rpe: "8" },
            { rir: 1.5 }, { rir: -1 }, { actualRestSeconds: -1 }, { notes: 42 }, { notes: "x".repeat(2001) },
            { status: "skipped", completed: true }, { completedAt: "2026-12-10T05:00:00.000Z" },
            { plannedSetNumber: 2 }, { setId: "000000000000000000000000" }
        ]) {
            await api.patch(path).send(fields).expect(400);
        }
        const { body } = await api.get("/api/workouts/active").expect(200);
        expect(body.data.exercises[0].sets[0]).toMatchObject({
            status: "pending", plannedSetNumber: 1, setType: "working", completed: false
        });
        expect(body.data.exercises[0].sets[0]).not.toHaveProperty("completedAt");
    });

    it("checks ownership, session revisions and positions before reordering", async () => {
        const api = client(app);
        const other = client(app, await signIn());
        const { body } = await api.get("/api/workouts/active").expect(200);
        const before = body.data;
        const path = `${exercisePath}/sets/reorder`;
        const positions = { fromSetNumber: 1, toSetNumber: 2 };
        await other.patch(path).send({ ...positions, version: before.__v }).expect(404);
        await api.patch(path).send(positions).expect(400);
        await api.patch(path).send({ ...positions, toSetNumber: 0, version: before.__v }).expect(400);
        await api.patch(path).send({ ...positions, toSetNumber: 10, version: before.__v }).expect(404);
        await api.patch(path).send({ ...positions, version: before.__v + 1 }).expect(409);
        const unchanged = await api.patch(path).send({ fromSetNumber: 1, toSetNumber: 1, version: before.__v }).expect(200);
        expect(unchanged.body.data).toEqual(before);
    });

    it("assigns IDs to edited legacy sets without inventing earlier completion times or plan positions", async () => {
        const session = await WorkoutSession.findById(sessionId).orFail();
        session.exercises[0].sets[0] = { setNumber: 1, completed: true, weight: 20, reps: 8 };
        session.markModified("exercises");
        await session.save();

        const { body } = await client(app).patch(`${exercisePath}/sets/1`)
            .send({ completed: true, notes: "Earlier set" }).expect(200);
        const set = body.data.exercises[0].sets[0];
        expect(set).toMatchObject({ completed: true, weight: 20, reps: 8, setId: expect.any(String) });
        for (const field of ["completedAt", "plannedSetNumber", "setType"]) expect(set).not.toHaveProperty(field);
    });
});
