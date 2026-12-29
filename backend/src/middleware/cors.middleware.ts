import cors from "cors";

export const createCorsMiddleware = (
    allowedOrigins: readonly string[]
) => {

    const trustedOrigins = new Set(allowedOrigins);

    return cors({
        origin: (origin, callback) => {

            if (!origin) {
                callback(null, false);
                return;
            }

            callback(null, trustedOrigins.has(origin));
        },

        credentials: true,

        methods: [
            "GET",
            "HEAD",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS"
        ],

        allowedHeaders: [
            "Content-Type",
            "X-Workout-Owner",
            "Idempotency-Key"
        ],

        maxAge: 600,

        optionsSuccessStatus: 204
    });
};
