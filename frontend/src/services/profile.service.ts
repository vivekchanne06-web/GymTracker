import api from "../api/axios";

import type {
    ApiResponse
} from "../types/api.types";

import type {
    IProfile,
    ProfileInput
} from "../types/profile.types";


// Get personal fitness profile
export const getProfile = async (
): Promise<IProfile | null> => {

    const response = await api.get<
        ApiResponse<IProfile | null>
    >("/profile");

    return response.data.data;
};


// Create or update personal fitness profile
export const saveProfile = async (
    data: ProfileInput
): Promise<IProfile> => {

    const response = await api.put<
        ApiResponse<IProfile>
    >("/profile", data);

    return response.data.data;
};