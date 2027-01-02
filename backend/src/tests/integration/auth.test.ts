import { describe, expect, it } from "vitest";
import request from "supertest";
import { Types } from "mongoose";

import "../setup.ts";

import {
    client,
    deviceCookie,
    signIn,
    userId
} from "../fixtures/session.fixture.ts";

import app from "../../app.ts";

import User from "../../models/user.model.ts";
import AuthSession from "../../models/authSession.model.ts";
import WorkoutPlan from "../../models/workoutPlan.model.ts";
import Exercise from "../../models/exercise.model.ts";

import {
    findOrCreateGoogleUser
} from "../../services/authUser.service.ts";

import {
    testWorkoutPlans
} from "../fixtures/workoutPlan.fixture.ts";

import {
    testWorkoutExercises
} from "../fixtures/workoutExercise.fixture.ts";

const auth = "/api/v1/auth";
const programPath = "/api/workout-plans/programs";


describe("Authenticated API", () => {
    it("registers by Google subject and preserves an existing account", async () => {
        await User.init();

        const identity = {
            googleId: "verified-sub",
            email: "A@example.org",
            name: "Athlete"
        };

        const logins = await Promise.all([
            findOrCreateGoogleUser(identity),
            findOrCreateGoogleUser(identity)
        ]);

        expect(
            logins.filter(login => login.isNewUser)
        ).toHaveLength(1);

        expect(String(logins[0]!.user._id))
            .toBe(String(logins[1]!.user._id));

        await expect(
            findOrCreateGoogleUser({
                ...identity,
                googleId: "different-sub"
            })
        ).rejects.toThrow();

        await User.updateOne(
            {
                googleId: identity.googleId
            },
            {
                status: "suspended"
            }
        );

        await expect(
            findOrCreateGoogleUser(identity)
        ).rejects.toThrow();
    });


    it("persists onboarding, custom plans and preferences and deletes only the confirmed account", async () => {
        const a = client(app);
        const b = client(app, await signIn());

        expect(
            (await a.get("/api/onboarding"))
                .body.data.onboardingCompleted
        ).toBe(false);

        await a
            .post("/api/onboarding/complete")
            .expect(400);

        await a
            .patch("/api/onboarding")
            .send({
                name: "Runner",
                existingRoutine: "Intervals",

                preferences: {
                    timezone: "America/New_York",
                    restDays: [],
                    preferAiSplit: true
                }
            })
            .expect(200);

        await a
            .patch("/api/profile")
            .send({
                height: 170,
                dateOfBirth: "1995-01-01",
                fitnessGoals: ["Strength"]
            })
            .expect(200);

        await a
            .patch("/api/preferences")
            .send({
                units: "imperial",
                defaultRestSeconds: 60
            })
            .expect(200);

        await a
            .post("/api/body-measurements")
            .send({ weight: 70 })
            .expect(201);

        await a
            .post("/api/onboarding/complete")
            .expect(200);

        expect(
            (await a.get("/api/onboarding")).body.data
        ).toMatchObject({
            onboardingCompleted: true,

            measurement: {
                weight: 70
            },

            profile: {
                existingRoutine: "Intervals",

                preferences: {
                    restDays: [],
                    timezone: "America/New_York",
                    units: "imperial"
                }
            }
        });

        // Legacy completion does not enroll an existing user in the new reminder.
        expect((await a.get("/api/onboarding")).body.data.profile.setupSections).toBeUndefined();
        await a.patch("/api/onboarding").send({ setupSection: "invalid" }).expect(400);
        await a.patch("/api/profile").send({ setupSection: "later" }).expect(400);
        for (const setupSection of ["about", "training", "training", "later"]) {
            await a.patch("/api/onboarding").send({ setupSection }).expect(200);
        }
        expect((await a.get("/api/onboarding")).body.data.profile).toMatchObject({
            setupSections: ["about", "training", "later"], name: "Runner", onboardingCompleted: true,
            preferences: { units: "imperial", timezone: "America/New_York" }
        });
        expect(
            (await b.get("/api/onboarding")).body.data.profile
        ).toBeNull();

        await Exercise.insertMany(testWorkoutExercises);

        // Create a V2 workout program.
        const created = await a
            .post(programPath)
            .send({
                name: "Saturday Program",

                days: [
                    {
                        name: "Saturday",
                        split: "Full body",
                        muscleGroups: [],
                        exercises: testWorkoutPlans[0]!.exercises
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

        await a
            .post(
                `${programPath}/${created.body.data._id}/activate`
            )
            .expect(200);

        expect(
            (await b.get("/api/workout-plans")).body.data
        ).toEqual([]);

        const other = await b
            .post("/api/body-measurements")
            .send({ weight: 62 })
            .expect(201);

        await a
            .delete("/api/account")
            .expect(400);

        await a
            .delete("/api/account")
            .send({
                confirmation: "DELETE"
            })
            .expect(200);

        await a
            .get("/api/profile")
            .expect(401);

        await b
            .get(
                "/api/body-measurements/" +
                other.body.data._id
            )
            .expect(200);

        expect(
            await WorkoutPlan.countDocuments({
                userId
            })
        ).toBe(0);

        expect(
            await AuthSession.countDocuments({
                userId
            })
        ).toBe(0);
    });


    it("checks session, account status and origin before private operations", async () => {
        await request(app)
            .get("/api/profile")
            .expect(401);

        await request(app)
            .patch("/api/profile")
            .set("Cookie", await deviceCookie(userId))
            .expect(403);

        const expired = await deviceCookie(userId);

        await AuthSession.updateMany(
            { userId },
            {
                $set: {
                    expiresAt: new Date(0)
                }
            }
        );

        await client(app, expired)
            .get(auth + "/session")
            .expect(401);

        const fresh = await deviceCookie(userId);

        await User.updateOne(
            {
                _id: userId
            },
            {
                $set: {
                    status: "suspended"
                }
            }
        );

        await client(app, fresh)
            .get("/api/profile")
            .expect(401);
    });


    it("isolates device lists and enforces all three logout scopes", async () => {
        const otherDevice = client(
            app,
            await deviceCookie(userId)
        );

        const stranger = client(
            app,
            await signIn()
        );

        const listing = await client(app)
            .get(auth + "/sessions")
            .expect(200);

        expect(listing.body.data)
            .toHaveLength(2);

        expect(listing.body.data[0])
            .not.toHaveProperty("tokenHash");

        await stranger
            .delete(
                auth +
                "/sessions/" +
                listing.body.data[0]._id
            )
            .expect(404);

        await client(app)
            .post(auth + "/logout-others")
            .expect(200);

        await otherDevice
            .get(auth + "/session")
            .expect(401);

        await client(app)
            .get(auth + "/session")
            .expect(200);

        const current = client(
            app,
            await deviceCookie(userId)
        );

        await current
            .post(auth + "/logout")
            .expect(200);

        await current
            .get(auth + "/session")
            .expect(401);

        await client(app)
            .post(auth + "/logout-all")
            .expect(200);

        await client(app)
            .get(auth + "/session")
            .expect(401);

        await stranger
            .get(auth + "/session")
            .expect(200);
    });


    it("keeps private workouts, measurements and analytics with their owner", async () => {
        const other = new Types.ObjectId();

        const b = client(
            app,
            await signIn(other)
        );

        const a = client(app);

        const record = await a
            .post("/api/body-measurements")
            .send({ weight: 73 })
            .expect(201);

        const measurement =
            "/api/body-measurements/" +
            record.body.data._id;

        await b
            .get(measurement)
            .query({ userId })
            .expect(404);

        await b
            .patch(measurement)
            .send({ weight: 90 })
            .expect(404);

        await b
            .delete(measurement)
            .expect(404);

        expect(
            (
                await b.get("/api/body-analytics/progress")
            ).body.data
        ).toBeNull();

        await Exercise.insertMany(testWorkoutExercises);

        // Preserve regression coverage for existing legacy records.
        await WorkoutPlan.insertMany(
            [userId, other].map(id => ({
                ...testWorkoutPlans[0],
                userId: id,
                day: 7,
                split: "Full body"
            }))
        );

        await a.post("/api/workouts/start").send({ userId: other }).expect(400);
        const [first, second] = await Promise.all([
            a
                .post("/api/workouts/start")
                .expect(200),

            b
                .post("/api/workouts/start")
                .expect(200)
        ]);

        expect(first.body.data.userId)
            .toBe(String(userId));

        expect(second.body.data.userId)
            .toBe(String(other));

        const workout = first.body.data._id;

        await b
            .patch("/api/workouts/" + workout + "/cancel")
            .expect(404);

        await b
            .post(
                "/api/workouts/" +
                workout +
                "/exercises/0/sets"
            )
            .expect(404);

        await b
            .delete(
                "/api/workouts/" +
                workout +
                "/cardio/0"
            )
            .expect(404);

        await b
            .get("/api/workout-history/" + workout)
            .expect(404);

        await b
            .get(
                "/api/workout-history/" +
                workout +
                "/summary"
            )
            .expect(404);

        await a
            .patch(
                "/api/workouts/" +
                workout +
                "/exercises/0/sets/1"
            )
            .send({
                weight: 40,
                reps: 5,
                completed: true
            })
            .expect(200);

        await a
            .patch("/api/workouts/" + workout + "/finish")
            .expect(200);

        expect(
            (await b.get("/api/dashboard"))
                .body.data.recentWorkouts
        ).toEqual([]);

        expect(
            (await b.get("/api/workout-history"))
                .body.data.pagination.total
        ).toBe(0);

        expect(
            (
                await b.get(
                    "/api/exercises/barbell-bench-press/previous"
                )
            ).body.data
        ).toBeNull();

        expect(
            (await b.get("/api/calendar/today"))
                .body.data.status
        ).toBe("In Progress");
    });
});
