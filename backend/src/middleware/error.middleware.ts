import type {
    RequestHandler,
    ErrorRequestHandler
} from "express";

import mongoose from "mongoose";
import { AIConsentError } from "../services/ai/consent.policy.ts";
import { AIProviderError } from "../services/ai/provider.ts";
import { RecommendationValidationError } from "../services/ai/recommendation.schema.ts";
import { RecommendationHistoryError } from "../services/ai/recommendationHistory.policy.ts";
import { RecommendationDecisionError } from "../services/ai/recommendationDecision.policy.ts";
import { AIContextError } from "../services/ai/workoutTarget.ts";
import { AISafetyError } from "../services/ai/safety.policy.ts";


// Handle routes that do not exist
export const notFound: RequestHandler = (req, res) => {

    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.path}`
    });
};


// Global error handling middleware
export const errorHandler: ErrorRequestHandler = (
    error,
    req,
    res,
    next
) => {

    if (res.headersSent) {
        next(error);
        return;
    }

    let statusCode = 500;
    let message = "Internal server error";

    if (error instanceof AIConsentError || error instanceof AISafetyError) {
        res.status(error.status).json({ success: false, message: error.message, code: error.code });
        return;
    }

    if (error instanceof RecommendationHistoryError || error instanceof RecommendationDecisionError ||
        error instanceof AIContextError || error instanceof AIProviderError || error instanceof RecommendationValidationError) {
        const statuses: Record<string, number> = {
            INVALID_GENERATION_REQUEST: 400, INVALID_DECISION: 400, INVALID_OWNER: 400,
            DECISION_NOT_FOUND: 404, NO_UPCOMING_WORKOUT: 409, EXERCISE_UNAVAILABLE: 409,
            GENERATION_IN_PROGRESS: 409, REGENERATION_REQUIRED: 409, STALE_GENERATION: 409,
            HISTORY_LIMIT: 409, CONTEXT_CHANGED: 409, DECISION_CONFLICT: 409, DECISION_CONTEXT_CHANGED: 409,
            DECISION_LIMIT: 409, EQUIPMENT_CONFIRMATION_REQUIRED: 422, CONTEXT_TOO_LARGE: 422,
            REQUEST_BUDGET_EXCEEDED: 422, COMPLETION_LIMIT_REACHED: 422, USAGE_BUDGET_EXCEEDED: 422,
            RATE_LIMITED: 429, TIMEOUT: 504, INVALID_RESPONSE: 502, INVALID_REQUEST: 502,
        };
        res.status(statuses[error.code] ?? (error instanceof RecommendationValidationError ? 502 : 503)).json({
            success: false, code: error.code, message: error.message,
            ...(error instanceof RecommendationHistoryError && error.progress ? { progress: error.progress } : {}),
        });
        return;
    }

    // Mongoose schema validation error
    if (error instanceof mongoose.Error.ValidationError) {

        statusCode = 400;

        message = "Invalid request data";

    }

    // Invalid MongoDB ObjectId or field type
    else if (error instanceof mongoose.Error.CastError) {

        statusCode = 400;
        message = `Invalid value for ${error.path}`;

    }

    // Handle conflicting concurrent document updates
    else if (error instanceof mongoose.Error.VersionError) {

        statusCode = 409;
        message = "Workout data has changed. Refresh and try again.";

    }

    // MongoDB duplicate key error
    else if (error?.code === 11000) {

        statusCode = 409;
        message = "Record already exists";

    }

    // Invalid JSON request body
    else if (
        error instanceof SyntaxError &&
        "status" in error &&
        error.status === 400
    ) {

        statusCode = 400;
        message = "Invalid JSON request body";

    }

    else if (error?.type === "entity.too.large") {
        statusCode = 413;
        message = "Request body too large";
    }

    else if (error?.type === "encoding.unsupported" || error?.type === "charset.unsupported") {
        statusCode = 415;
        message = "Unsupported request encoding";
    }

    // Handle existing service errors
    else if (error instanceof Error) {

        const notFoundErrors = [
            "Session not found",
            "Workout session not found",
            "Workout plan not found",
            "Exercise not found",
            "Set not found",
            "Cardio session not found",
            "Body measurement not found",
            "Workout template not found",
        ];

        const conflictErrors = [
            "Today is your rest day",
            "Today is already a rest day",
            "Today's workout is already completed",
            "Today's workout is already skipped",
            "Only active workouts can be modified",
            "Resume the workout before modifying it",
            "Workout is already paused",
            "Workout is not paused",
            "Workout version conflict",
            "Workout start request key was reused with different options",
            "Workout set request key was reused with different options",
            "Workout set request limit reached",
            "Workout storage limit reached",
            "Complete or cancel your active workout first",
            "Exercise is skipped",
            "Cannot remove an exercise with completed sets",
            "Workout is not completed",
            "Workout feedback is unavailable for this status",
            "Workout plan version conflict",
            "No scheduled workout today",
            "Workout already rescheduled",
        ];

        if (error.message === "Sign in again before deleting your account" ||
            error.message === "Account is not active") {
            statusCode = 403;
            message = error.message;
        } else if (notFoundErrors.includes(error.message)) {

            statusCode = 404;
            message = error.message;

        } else if (conflictErrors.includes(error.message)) {

            statusCode = 409;
            message = error.message;

        } else if (
            error.message.startsWith("Invalid ") ||
            error.message.endsWith(" is required") ||
            error.message.endsWith(" are required") ||
            error.message.startsWith("Complete at least") ||
            error.message.startsWith("Add an unfinished set") ||
            error.message.startsWith("Preloaded exercises") ||
            error.message === "Exercise slot not found"
        ) {

            statusCode = 400;
            message = error.message;

        }
    }

    // Log unexpected server errors
    if (statusCode === 500) {
        console.error("Unexpected API error", req.method);
    }

    // Send consistent error response
    res.status(statusCode).json({
        success: false,
        message
    });
};
