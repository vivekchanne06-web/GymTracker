import type { RequestHandler } from "express";

import {
    getProfile,
    saveProfile
} from "../services/profile.service.ts";

import {
    FitnessGoal,
    Gender
} from "../types/profile.types.ts";


// Get personal fitness profile
export const getProfileController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const profile = await getProfile();

        res.status(200).json({
            success: true,
            data: profile
        });

    } catch (error) {
        next(error);
    }
};


// Create or update personal fitness profile
export const saveProfileController: RequestHandler = async (
    req,
    res,
    next
) => {
    try {
        const {
            name,
            dateOfBirth,
            gender,
            height,
            fitnessGoals,
            targetWeight,
            targetWaist,
            trainingDaysPerWeek
        } = req.body ?? {};

        // Validate name
        if (typeof name !== "string" || !name.trim()) {
            throw new Error("Invalid name");
        }

        // Validate date of birth
        if (typeof dateOfBirth !== "string") {
            throw new Error("Invalid date of birth");
        }

        const birthDate = new Date(dateOfBirth);

        if (
            Number.isNaN(birthDate.getTime()) ||
            birthDate >= new Date()
        ) {
            throw new Error("Invalid date of birth");
        }

        // Validate gender
        if (
            gender !== undefined &&
            !Object.values(Gender).includes(gender)
        ) {
            throw new Error("Invalid gender");
        }

        // Validate height
        if (!Number.isFinite(height) || height <= 0) {
            throw new Error("Invalid height");
        }

        // Validate fitness goals
        if (
            !Array.isArray(fitnessGoals) ||
            fitnessGoals.length === 0 ||
            !fitnessGoals.every(goal =>
                Object.values(FitnessGoal).includes(goal)
            )
        ) {
            throw new Error("Invalid fitness goals");
        }

        // Validate optional target weight
        if (
            targetWeight !== undefined &&
            (!Number.isFinite(targetWeight) || targetWeight <= 0)
        ) {
            throw new Error("Invalid target weight");
        }

        // Validate optional target waist
        if (
            targetWaist !== undefined &&
            (!Number.isFinite(targetWaist) || targetWaist <= 0)
        ) {
            throw new Error("Invalid target waist");
        }

        // Validate training frequency
        if (
            trainingDaysPerWeek !== undefined &&
            (
                !Number.isInteger(trainingDaysPerWeek) ||
                trainingDaysPerWeek < 1 ||
                trainingDaysPerWeek > 7
            )
        ) {
            throw new Error("Invalid training days per week");
        }

        const profile = await saveProfile({
            name,
            dateOfBirth: birthDate,
            gender,
            height,
            fitnessGoals,
            targetWeight,
            targetWaist,
            trainingDaysPerWeek
        });

        res.status(200).json({
            success: true,
            data: profile
        });

    } catch (error) {
        next(error);
    }
};