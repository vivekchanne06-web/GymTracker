import Profile from "../models/profile.model.ts";

import type { IProfile } from "../types/profile.types.ts";


type ProfileInput = Pick<
    IProfile,
    "name" |
    "dateOfBirth" |
    "height" |
    "fitnessGoals"
> & Partial<
    Pick<
        IProfile,
        "gender" |
        "targetWeight" |
        "targetWaist" |
        "trainingDaysPerWeek"
    >
>;


// Get personal fitness profile
export const getProfile = async () => {
    return await Profile.findOne().lean();
};


// Create or update personal profile
export const saveProfile = async (
    data: ProfileInput
) => {
    const profileData = {
        name: data.name.trim(),
        dateOfBirth: data.dateOfBirth,
        gender: data.gender,
        height: data.height,
        fitnessGoals: data.fitnessGoals,
        targetWeight: data.targetWeight,
        targetWaist: data.targetWaist,
        trainingDaysPerWeek: data.trainingDaysPerWeek ?? 6
    };

    const existingProfile = await Profile.findOne();

    // Create profile for the first time
    if (!existingProfile) {
        const profile = await Profile.create(profileData);

        return profile.toObject();
    }

    // Update existing profile
    existingProfile.set(profileData);

    await existingProfile.save();

    return existingProfile.toObject();
};