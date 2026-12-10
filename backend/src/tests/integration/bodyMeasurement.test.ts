import {
    describe,
    it,
    expect,
    afterAll,
    vi
} from "vitest";

import request from "supertest";
import mongoose from "mongoose";

import BodyMeasurement from "../../models/bodyMeasurement.model.ts";

import "../setup.ts";


vi.stubEnv("GYM_AUTH_DISABLED", "true");

const { default: app } = await import("../../app.ts");

afterAll(() => {
    vi.unstubAllEnvs();
});


// ==========================================
// BODY MEASUREMENT API
// ==========================================

describe("Body Measurement API", () => {

    const measurementPath = "/api/body-measurements";


    // Reusable test fixture
    const validMeasurement = {
        date: "2026-12-01",
        weight: 75,
        waist: 32,
        neck: 14,
        bodyFatPercentage: 20,
        notes: "Test measurement"
    };


    // Helper to create a measurement
    const createTestMeasurement = async (
        changes: Partial<typeof validMeasurement> = {}
    ) => {

        const response = await request(app)
            .post(measurementPath)
            .send({
                ...validMeasurement,
                ...changes
            });

        expect([200, 201]).toContain(response.status);
        expect(response.body.success).toBe(true);

        return response.body.data;

    };


    // ==========================================
    // EMPTY MEASUREMENTS
    // ==========================================

    it("should return empty measurement history", async () => {

        const response = await request(app)
            .get(measurementPath);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveLength(0);

    });


    it("should return null when no latest measurement exists", async () => {

        const response = await request(app)
            .get(`${measurementPath}/latest`);

        expect(response.status).toBe(200);
        expect(response.body.data).toBeNull();

    });


    // ==========================================
    // CREATE MEASUREMENT
    // ==========================================

    it("should create and persist a body measurement", async () => {

        const measurement = await createTestMeasurement();

        expect(measurement._id).toBeDefined();

        expect(measurement).toMatchObject({
            weight: 75,
            waist: 32,
            neck: 14,
            bodyFatPercentage: 20
        });

        const savedMeasurement =
            await BodyMeasurement.findById(measurement._id);

        expect(savedMeasurement).not.toBeNull();
        expect(savedMeasurement?.weight).toBe(75);

        expect(await BodyMeasurement.countDocuments())
            .toBe(1);

    });


    // ==========================================
    // GET MEASUREMENT BY ID
    // ==========================================

    it("should retrieve a measurement by ID", async () => {

        const measurement = await createTestMeasurement();

        const response = await request(app)
            .get(`${measurementPath}/${measurement._id}`);

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            _id: measurement._id,
            weight: 75,
            waist: 32
        });

    });


    // ==========================================
    // MEASUREMENT HISTORY
    // ==========================================

    it("should return measurement history in latest-first order", async () => {

        await createTestMeasurement({
            date: "2026-12-01",
            weight: 75
        });

        await createTestMeasurement({
            date: "2026-12-08",
            weight: 74
        });

        await createTestMeasurement({
            date: "2026-12-04",
            weight: 74.5
        });

        const response = await request(app)
            .get(measurementPath);

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(3);

        const weights = response.body.data.map(
            (measurement: { weight: number }) =>
                measurement.weight
        );

        expect(weights).toEqual([74, 74.5, 75]);

    });


    // ==========================================
    // LATEST MEASUREMENT
    // ==========================================

    it("should return the latest measurement based on its date", async () => {

        const latest = await createTestMeasurement({
            date: "2026-12-08",
            weight: 74
        });

        // Insert an older measurement afterwards
        await createTestMeasurement({
            date: "2026-12-01",
            weight: 75
        });

        const response = await request(app)
            .get(`${measurementPath}/latest`);

        expect(response.status).toBe(200);

        expect(response.body.data._id)
            .toBe(latest._id);

        expect(response.body.data.weight)
            .toBe(74);

    });


    // ==========================================
    // UPDATE MEASUREMENT
    // ==========================================

    it("should update a measurement while preserving other fields", async () => {

        const measurement = await createTestMeasurement();

        const response = await request(app)
            .patch(`${measurementPath}/${measurement._id}`)
            .send({
                weight: 74,
                waist: 31
            });

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            _id: measurement._id,
            weight: 74,
            waist: 31,
            neck: 14,
            bodyFatPercentage: 20,
            notes: "Test measurement"
        });

        const savedMeasurement =
            await BodyMeasurement.findById(measurement._id);

        expect(savedMeasurement?.weight).toBe(74);
        expect(savedMeasurement?.waist).toBe(31);

    });


    // ==========================================
    // INVALID MEASUREMENT CREATION
    // ==========================================

    it.each([
        {
            name: "negative weight",
            changes: { weight: -75 }
        },
        {
            name: "negative waist",
            changes: { waist: -32 }
        },
        {
            name: "invalid body fat percentage",
            changes: { bodyFatPercentage: 101 }
        }
    ])("should reject $name", async ({ changes }) => {

        const response = await request(app)
            .post(measurementPath)
            .send({
                ...validMeasurement,
                ...changes
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

        expect(await BodyMeasurement.countDocuments())
            .toBe(0);

    });


    // ==========================================
    // INVALID UPDATE
    // ==========================================

    it("should preserve existing data after an invalid update", async () => {

        const measurement = await createTestMeasurement();

        const response = await request(app)
            .patch(`${measurementPath}/${measurement._id}`)
            .send({
                weight: -75
            });

        expect(response.status).toBe(400);

        const savedMeasurement =
            await BodyMeasurement.findById(measurement._id);

        expect(savedMeasurement?.weight).toBe(75);
        expect(savedMeasurement?.waist).toBe(32);

    });


    // ==========================================
    // DELETE MEASUREMENT
    // ==========================================

    it("should permanently delete a measurement", async () => {

        const measurement = await createTestMeasurement();

        const response = await request(app)
            .delete(`${measurementPath}/${measurement._id}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const deletedMeasurement =
            await BodyMeasurement.findById(measurement._id);

        expect(deletedMeasurement).toBeNull();

        expect(await BodyMeasurement.countDocuments())
            .toBe(0);

    });


    // ==========================================
    // NONEXISTENT MEASUREMENT
    // ==========================================

    it("should return 404 when retrieving a nonexistent measurement", async () => {

        const unknownId = new mongoose.Types.ObjectId();

        const response = await request(app)
            .get(`${measurementPath}/${unknownId}`);

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    it("should return 404 when updating a nonexistent measurement", async () => {

        const unknownId = new mongoose.Types.ObjectId();

        const response = await request(app)
            .patch(`${measurementPath}/${unknownId}`)
            .send({
                weight: 74
            });

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    it("should return 404 when deleting a nonexistent measurement", async () => {

        const unknownId = new mongoose.Types.ObjectId();

        const response = await request(app)
            .delete(`${measurementPath}/${unknownId}`);

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);

    });


    // ==========================================
    // INVALID MONGODB ID
    // ==========================================

    it("should return 400 for an invalid measurement ID", async () => {

        const response = await request(app)
            .get(`${measurementPath}/invalid-id`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);

    });

});