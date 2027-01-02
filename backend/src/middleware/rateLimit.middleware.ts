import { rateLimit } from "express-rate-limit";

const createRateLimiter = (
    windowMs: number,
    limit: number,
    message: string
) => {

    return rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        message: {
            success: false,
            message
        }
    });
};

export const googleLoginLimiter = createRateLimiter(
    15 * 60 * 1000,
    20,
    "Too many sign-in attempts. Please try again later."
);

export const googleCallbackLimiter = createRateLimiter(
    15 * 60 * 1000,
    30,
    "Too many authentication requests. Please try again later."
);

export const sessionLimiter = createRateLimiter(
    60 * 1000,
    120,
    "Too many session requests. Please try again later."
);

export const logoutLimiter = createRateLimiter(
    15 * 60 * 1000,
    20,
    "Too many logout requests. Please try again later."
);

export const apiLimiter = createRateLimiter(
    60 * 1000,
    300,
    "Too many requests. Please try again later."
);

// AI generation only: protect the single free-tier key without new storage.
// All requests (including reuse) count; decisions and manual tracking do not.
// Restarting the monolith resets these counters; Groq enforces its own quotas.
export const aiOwnerGenerationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, limit: 6, keyGenerator: req => req.auth!.userId,
    standardHeaders: "draft-7", legacyHeaders: false,
    message: { success: false, code: "AI_REQUEST_LIMIT", message: "Too many AI requests. Continue manually and try again later." },
});
export const aiSharedGenerationLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000, limit: 60, keyGenerator: () => "groq-free",
    standardHeaders: "draft-7", legacyHeaders: false,
    message: { success: false, code: "AI_REQUEST_LIMIT", message: "The shared AI request allowance is exhausted. Continue manually." },
});
