import {
    describe,
    it,
    expect,
    afterAll,
    vi
} from "vitest";

import request from "supertest";

import Profile from "../../models/profile.model.ts";

import {
    Gender,
    FitnessGoal
} from "../../types/profile.types.ts";

import "../setup.ts";


vi.stubEnv("GYM_AUTH_DISABLED", "true");

const { default: app } = await import("../../app.ts");


afterAll(() => {
    vi.unstubAllEnvs();
});


// ==========================================
// PROFILE MANAGEMENT
// ==========================================

describe("Profile API", () => {

    const profilePath = "/api/profile";


    // Reusable profile fixture
    const validProfile = {
        name: "Test User",
        dateOfBirth: "2000-01-15",
        gender: Gender.MALE,
        height: 175,
        fitnessGoals: [
            FitnessGoal.FAT_LOSS,
            FitnessGoal.STRENGTH
        ],
        targetWeight: 70,
        targetWaist: 30,
        trainingDaysPerWeek: 6
    };


    // Helper to save profile
    const saveTestProfile = async () => {

        const response = await request(app)
            .put(profilePath)
            .send(validProfile);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        return response.body.data;

    };


    // ==========================================
    // EMPTY PROFILE
    // ==========================================

    it("should return null when no profile exists", async () => {

        const response = await request(app)
            .get(profilePath);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeNull();

    });


    // ==========================================
    // CREATE PROFILE
    // ==========================================

    it("should create a new profile", async () => {

        const profile = await saveTestProfile();

        expect(profile._id).toBeDefined();

        expect(profile).toMatchObject({
            name: "Test User",
            gender: Gender.MALE,
            height: 175,
            targetWeight: 70,
            targetWaist: 30,
            trainingDaysPerWeek: 6
        });

        expect(profile.fitnessGoals).toEqual([
            FitnessGoal.FAT_LOSS,
            FitnessGoal.STRENGTH
        ]);

        // Verify database persistence
        const savedProfile = await Profile.findById(
            profile._id
        );

        expect(savedProfile).not.toBeNull();

        expect(await Profile.countDocuments())
            .toBe(1);

    });


    // ==========================================
    // GET PROFILE
    // ==========================================

    it("should retrieve the saved profile", async () => {

        const savedProfile = await saveTestProfile();

        const response = await request(app)
            .get(profilePath);

        expect(response.status).toBe(200);

        expect(response.body.data._id)
            .toBe(savedProfile._id);

        expect(response.body.data.name)
            .toBe(validProfile.name);

    });


    // ==========================================
    // UPDATE PROFILE
    // ==========================================

    it("should update an existing profile", async () => {

        const originalProfile = await saveTestProfile();

        const response = await request(app)
            .put(profilePath)
            .send({
                ...validProfile,
                name: "Updated Test User",
                targetWeight: 72,
                targetWaist: 31
            });

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            _id: originalProfile._id,
            name: "Updated Test User",
            targetWeight: 72,
            targetWaist: 31
        });

        expect(await Profile.countDocuments())
            .toBe(1);

    });


    // ==========================================
    // SINGLE USER PROFILE
    // ==========================================

    it("should maintain only one profile after multiple updates", async () => {

        const originalProfile = await saveTestProfile();

        for (const targetWeight of [72, 71, 70]) {

            const response = await request(app)
                .put(profilePath)
                .send({
                    ...validProfile,
                    targetWeight
                });

            expect(response.status).toBe(200);

            expect(response.body.data._id)
                .toBe(originalProfile._id);

        }

        expect(await Profile.countDocuments())
            .toBe(1);

    });


    // ==========================================
    // NAME NORMALIZATION
    // ==========================================

    it("should trim whitespace from the profile name", async () => {

        const response = await request(app)
            .put(profilePath)
            .send({
                ...validProfile,
                name: "  Test User  "
            });

        expect(response.status).toBe(200);

        expect(response.body.data.name)
            .toBe("Test User");

    });


    // ==========================================
    // INVALID PROFILE DATA
    // ==========================================

    it.each([
        {
            name: "empty name",
            changes: { name: "" }
        },
        {
            name: "whitespace-only name",
            changes: { name: "   " }
        },
        {
            name: "zero height",
            changes: { height: 0 }
        },
        {
            name: "negative height",
            changes: { height: -175 }
        },
        {
            name: "string height",
            changes: { height: "175" }
        },
        {
            name: "invalid gender",
            changes: { gender: "Invalid" }
        },
        {
            name: "invalid date of birth",
            changes: { dateOfBirth: "invalid-date" }
        },
        {
            name: "invalid fitness goal",
            changes: {
                fitnessGoals: ["Invalid"]
            }
        },
        {
            name: "negative target weight",
            changes: { targetWeight: -70 }
        },
        {
            name: "negative target waist",
            changes: { targetWaist: -30 }
        },
        {
            name: "zero training days",
            changes: { trainingDaysPerWeek: 0 }
        },
        {
            name: "more than seven training days",
            changes: { trainingDaysPerWeek: 8 }
        },
        {
            name: "decimal training days",
            changes: { trainingDaysPerWeek: 5.5 }
        }
    ])("should reject $name", async ({ changes }) => {

        const response = await request(app)
            .put(profilePath)
            .send({
                ...validProfile,
                ...changes
            });

        expect(response.status).toBe(400);

        expect(response.body.success).toBe(false);

        // Invalid profile must not be created
        expect(await Profile.countDocuments())
            .toBe(0);

    });


    // ==========================================
    // FAILED UPDATE
    // ==========================================

    it("should preserve the existing profile after an invalid update", async () => {

        const originalProfile = await saveTestProfile();

        const response = await request(app)
            .put(profilePath)
            .send({
                ...validProfile,
                height: -175
            });

        expect(response.status).toBe(400);

        const savedProfile = await Profile.findById(
            originalProfile._id
        );

        expect(savedProfile?.height).toBe(175);

        expect(savedProfile?.name)
            .toBe(validProfile.name);

        expect(await Profile.countDocuments())
            .toBe(1);

    });

});