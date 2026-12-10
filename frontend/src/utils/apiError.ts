import axios from "axios";

import type {
    ApiErrorResponse
} from "../types/api.types";


// Get a user-friendly error message
export const getErrorMessage = (
    error: unknown
): string => {

    if (axios.isAxiosError<ApiErrorResponse>(error)) {

        // Request timeout
        if (
            error.code === "ECONNABORTED" ||
            error.code === "ETIMEDOUT"
        ) {
            return "Request timed out. Please try again.";
        }

        // Network or connectivity failure
        if (!error.response) {
            return "Unable to connect to the server. Check your connection.";
        }

        // Extract backend error message
        const message = error.response.data?.message;

        if (typeof message === "string" && message.trim()) {
            return message;
        }

        // Fallback HTTP error messages
        switch (error.response.status) {

            case 400:
                return "Invalid request.";

            case 401:
                return "Authentication required.";

            case 403:
                return "Access denied.";

            case 404:
                return "Requested resource was not found.";

            case 409:
                return "A conflict occurred. Refresh and try again.";

            case 429:
                return "Too many requests. Please try again later.";

            case 500:
                return "Internal server error.";

            default:
                return "Request failed. Please try again.";
        }
    }

    // Standard JavaScript errors
    if (error instanceof Error) {
        return error.message;
    }

    // Unknown errors
    return "Something went wrong.";
};


// Get HTTP status code
export const getErrorStatus = (
    error: unknown
): number | undefined => {

    if (axios.isAxiosError(error)) {
        return error.response?.status;
    }

    return undefined;
};


// Check whether a request failed due to a conflict
export const isConflictError = (
    error: unknown
): boolean => {

    return getErrorStatus(error) === 409;
};


// Check whether authentication failed
export const isUnauthorizedError = (
    error: unknown
): boolean => {

    return getErrorStatus(error) === 401;
};


// Check whether a request was cancelled
export const isCancelledError = (
    error: unknown
): boolean => {

    return axios.isCancel(error);
};