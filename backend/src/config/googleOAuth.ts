import { OAuth2Client } from "google-auth-library";

const requireEnv = (name: string): string => {
    const value = process.env[name]?.trim();

    if (!value) {
        throw new Error(`Missing environment variable: ${name}`);
    }

    return value;
};

export const getGoogleOAuthConfig = () => {
    const clientId = requireEnv("GOOGLE_CLIENT_ID");
    const clientSecret = requireEnv("GOOGLE_CLIENT_SECRET");
    const callbackUrl = requireEnv("GOOGLE_CALLBACK_URL");
    const frontendUrl = requireEnv("FRONTEND_URL");
    const callback = new URL(callbackUrl);
    const frontend = new URL(frontendUrl);
    if (callback.pathname !== "/api/v1/auth/google/callback" ||
        [callback, frontend].some(url =>
            !["http:", "https:"].includes(url.protocol) ||
            url.username || url.password || url.search || url.hash ||
            (process.env.NODE_ENV === "production" && url.protocol !== "https:")
        )) {
        throw new Error("OAuth URL configuration failed");
    }
    return { clientId, clientSecret, callbackUrl, frontendUrl };
};

export const createGoogleOAuthClient = (): OAuth2Client => {
    const config = getGoogleOAuthConfig();

    return new OAuth2Client(
        config.clientId,
        config.clientSecret,
        config.callbackUrl
    );
};

export const GOOGLE_OAUTH_SCOPES = [
    "openid",
    "email",
    "profile"
];

export const OAUTH_TRANSACTION_DURATION = 10 * 60 * 1000;