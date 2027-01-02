export const SESSION_CONFIG = {
    cookieName: "gymtracker_v2_session",

    idle: 7 * 24 * 60 * 60 * 1000,
    duration: 30 * 24 * 60 * 60 * 1000,

    tokenBytes: 32,

    lastSeenUpdateInterval: 5 * 60 * 1000
} as const;