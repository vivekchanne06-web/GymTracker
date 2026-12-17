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