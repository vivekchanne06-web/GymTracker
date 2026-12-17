import { CodeChallengeMethod } from "google-auth-library";

import {
    createGoogleOAuthClient,
    getGoogleOAuthConfig,
    GOOGLE_OAUTH_SCOPES
} from "../config/googleOAuth.ts";

import { secureCompare } from "../utils/oauthSecurity.ts";


// ==================== GOOGLE IDENTITY ====================

export interface GoogleIdentity {
    googleId: string;
    name: string;
    email: string;
    avatarUrl?: string;
}


// ==================== AUTHORIZATION URL ====================

export const generateGoogleAuthUrl = (
    state: string,
    nonce: string,
    codeChallenge: string
): string => {

    const client = createGoogleOAuthClient();

    return client.generateAuthUrl({
        access_type: "online",
        scope: GOOGLE_OAUTH_SCOPES,
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        prompt: "select_account"
    });
};


// ==================== VERIFY GOOGLE IDENTITY ====================

export const verifyGoogleIdentity = async (
    code: string,
    codeVerifier: string,
    expectedNonce: string
): Promise<GoogleIdentity> => {

    const client = createGoogleOAuthClient();
    const config = getGoogleOAuthConfig();

    // Exchange authorization code for Google tokens
    const { tokens } = await client.getToken({
        code,
        codeVerifier,
        redirect_uri: config.callbackUrl
    });

    if (!tokens.id_token) {
        throw new Error("Google identity token missing");
    }

    // Verify signature, audience, issuer and expiration
    const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: config.clientId
    });

    const payload = ticket.getPayload();

    if (!payload) {
        throw new Error("Invalid Google identity");
    }

    // Verify nonce
    if (
        typeof payload.nonce !== "string" ||
        !secureCompare(payload.nonce, expectedNonce)
    ) {
        throw new Error("Invalid Google identity nonce");
    }

    // Verify required identity fields
    if (
        typeof payload.sub !== "string" || !payload.sub.trim() ||
        typeof payload.email !== "string" || !payload.email.trim() ||
        payload.email_verified !== true
    ) {
        throw new Error("Google identity verification failed");
    }

    return {
        googleId: payload.sub,
        name: payload.name?.trim() || "GymTracker User",
        email: payload.email.trim(),
        ...(payload.picture
            ? { avatarUrl: payload.picture }
            : {})
    };
};