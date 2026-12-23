import {
    describe,
    it,
    expect,
    afterAll,
    vi
} from "vitest";

import { client, userId } from "../fixtures/session.fixture.ts";

import Profile from "../../models/profile.model.ts";
import BodyMeasurement from "../../models/bodyMeasurement.model.ts";

import {
    Gender,
    FitnessGoal
} from "../../types/profile.types.ts";

import "../setup.ts";



const { default: app } = await import("../../app.ts");

afterAll(() => {
    vi.unstubAllEnvs();
});


// ==========================================
// REUSABLE TEST FIXTURES
// ==========================================

const createTestProfile = async () => {

    return Profile.create({
        userId,
        name: "Test User",
        dateOfBirth: new Date("2000-01-15"),
        gender: Gender.MALE,
        height: 175,
        fitnessGoals: [FitnessGoal.FAT_LOSS],
        targetWeight: 70,
        targetWaist: 30,
        trainingDaysPerWeek: 6
    });

};


const startingMeasurement = {
    userId,
    date: new Date("2026-12-01"),
    weight: 75,
    waist: 32,
    neck: 14,
    bodyFatPercentage: 21
};


const latestMeasurement = {
    userId,
    date: new Date("2026-12-08"),
    weight: 74,
    waist: 31,
    neck: 14,
    bodyFatPercentage: 20
};


// ==========================================
// BODY ANALYTICS TESTS
// ==========================================

describe("Body Analytics API", () => {

    const compositionPath =
        "/api/body-analytics/composition";

    const progressPath =
        "/api/body-analytics/progress";


    // ==========================================
    // MISSING DATA
    // ==========================================

    it("should return null composition when no data exists", async () => {

        const response = await client(app)
            .get(compositionPath);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeNull();

    });


    it("should return null composition when measurements are missing", async () => {

        await createTestProfile();

        const response = await client(app)
            .get(compositionPath);

        expect(response.status).toBe(200);
        expect(response.body.data).toBeNull();

    });


    it("should return null composition when profile is missing", async () => {

        await BodyMeasurement.create(latestMeasurement);

        const response = await client(app)
            .get(compositionPath);

        expect(response.status).toBe(200);
        expect(response.body.data).toBeNull();

    });


    // ==========================================
    // BODY COMPOSITION
    // ==========================================

    it("should calculate body composition from the latest measurement", async () => {

        await createTestProfile();

        await BodyMeasurement.create(latestMeasurement);

        // Insert an older measurement afterwards
        await BodyMeasurement.create(startingMeasurement);

        const response = await client(app)
            .get(compositionPath);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(response.body.data).toMatchObject({
            height: 175,
            weight: 74,
            waist: 31,
            bmi: 24.16,
            bodyFatPercentage: 20,
            fatMass: 14.8,
            leanBodyMass: 59.2,
            waistToHeightRatio: 0.45
        });

        expect(response.body.data.targets)
            .toMatchObject({
                targetWeight: 70,
                targetWaist: 30
            });

    });


    // ==========================================
    // AUTOMATIC BODY FAT ESTIMATION
    // ==========================================

    it("should estimate body fat when manual percentage is unavailable", async () => {

        await createTestProfile();

        await BodyMeasurement.create({
            userId,
            date: new Date("2026-12-01"),
            weight: 75,
            waist: 32,
            neck: 14
        });

        const response = await client(app)
            .get(compositionPath);

        expect(response.status).toBe(200);

        expect(response.body.data.bodyFatPercentage)
            .toBeCloseTo(15.98, 2);

        expect(response.body.data.fatMass)
            .toBeCloseTo(11.98, 2);

        expect(response.body.data.leanBodyMass)
            .toBeCloseTo(63.02, 2);

    });


    // ==========================================
    // OPTIONAL MEASUREMENTS
    // ==========================================

    it("should calculate BMI even when optional measurements are missing", async () => {

        await createTestProfile();

        await BodyMeasurement.create({
            userId,
            date: new Date("2026-12-01"),
            weight: 75
        });

        const response = await client(app)
            .get(compositionPath);

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            bmi: 24.49,
            bodyFatPercentage: null,
            fatMass: null,
            leanBodyMass: null,
            waistToHeightRatio: null
        });

    });


    // ==========================================
    // EMPTY PROGRESS
    // ==========================================

    it("should return null when no measurement progress exists", async () => {

        const response = await client(app)
            .get(progressPath);

        expect(response.status).toBe(200);
        expect(response.body.data).toBeNull();

    });


    // ==========================================
    // WEIGHT AND WAIST PROGRESS
    // ==========================================

    it("should calculate weight and waist progress correctly", async () => {

        await createTestProfile();

        await BodyMeasurement.insertMany([
            startingMeasurement,
            latestMeasurement
        ]);

        const response = await client(app)
            .get(progressPath);

        expect(response.status).toBe(200);

        const progress = response.body.data;

        expect(progress.totalMeasurements).toBe(2);

        expect(progress.weight).toMatchObject({
            starting: 75,
            current: 74,
            lowest: 74,
            highest: 75,
            lost: 1,
            lossPercentage: 1.33,
            averageWeeklyLoss: 1,
            target: 70,
            remaining: 4
        });

        expect(progress.waist).toMatchObject({
            starting: 32,
            current: 31,
            lost: 1,
            target: 30,
            remaining: 1
        });

        expect(progress.history).toHaveLength(2);

    });


    // ==========================================
    // INSUFFICIENT TRACKING PERIOD
    // ==========================================

    it("should not calculate weekly loss before seven elapsed days", async () => {

        await createTestProfile();

        await BodyMeasurement.insertMany([
            startingMeasurement,
            {
                ...latestMeasurement,
                date: new Date("2026-12-04")
            }
        ]);

        const response = await client(app)
            .get(progressPath);

        expect(response.status).toBe(200);

        expect(response.body.data.weight.lost)
            .toBe(1);

        expect(response.body.data.weight.averageWeeklyLoss)
            .toBeNull();

    });

});
it("preserves sparse observations, unit meaning and paged measurement history", async()=>{
    const api=client(app);
    await api.post("/api/body-measurements").send({date:"2026-01-01",weight:70}).expect(201);
    await api.post("/api/body-measurements").send({date:"2026-01-03",waist:30}).expect(201);
    await api.post("/api/body-measurements").send({date:"2026-01-04",arms:12,bodyFatPercentage:16}).expect(201);
    await api.post("/api/body-measurements").send({date:"2026-01-05",waist:29}).expect(201);
    const result=(await api.get("/api/body-analytics/progress").expect(200)).body.data;
    expect(result.weight).toMatchObject({current:70,lost:null});
    expect(result.waist).toMatchObject({previous:{value:30},current:29,displayValue:73.66,movingAverage:29.5});
    expect(result.metrics.arms.current).toBe(12);
    expect(result.metrics.hip.latest).toBeNull();
    const first=(await api.get("/api/body-measurements?limit=1").expect(200)).body;
    expect(first.data[0].waist).toBe(29);
    const second=await api.get("/api/body-measurements").query({limit:"1",cursor:first.nextCursor}).expect(200);
    expect(second.body.data[0].arms).toBe(12);
    await api.patch("/api/preferences").send({units:"imperial"}).expect(200);
    const part=(await api.get("/api/body-analytics/progress?from=2026-01-01&to=2026-01-03").expect(200)).body.data;
    expect(part.weight.displayUnit).toBe("lb");
    expect(part.waist.current).toBe(30);
    await api.post("/api/body-measurements").send({notes:"only"}).expect(400);
});
