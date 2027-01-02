export const getTrustedOrigins = (): string[] => {

    const configuredOrigins = process.env.FRONTEND_ORIGINS;

    if (!configuredOrigins?.trim()) {
        throw new Error("FRONTEND_ORIGINS is required");
    }

    const origins = configuredOrigins
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean)
        .map(origin => {

            const url = new URL(origin);

            if (
                !["http:", "https:"].includes(url.protocol) ||
                url.username ||
                url.password ||
                url.pathname !== "/" ||
                url.search ||
                url.hash
            ) {
                throw new Error("Invalid frontend origin");
            }

            if (
                process.env.NODE_ENV === "production" &&
                url.protocol !== "https:"
            ) {
                throw new Error(
                    "Production origins must use HTTPS"
                );
            }

            return url.origin;
        });

    if (origins.length === 0) {
        throw new Error("No trusted origins configured");
    }

    return [...new Set(origins)];
};