import OAuthTransaction from "../models/oauthTransaction.model.ts";

import {
    generateSecureToken,
    generateOAuthState,
    generateOAuthNonce,
    generateCodeVerifier,
    generateCodeChallenge,
    hashToken
} from "../utils/oauthSecurity.ts";

import {
    OAUTH_TRANSACTION_DURATION
} from "../config/googleOAuth.ts";


// ==================== CREATE TRANSACTION ====================

export const createOAuthTransaction = async () => {

    const state = generateOAuthState();
    const nonce = generateOAuthNonce();
    const codeVerifier = generateCodeVerifier();
    const browserBinding = generateSecureToken();

    const codeChallenge = generateCodeChallenge(codeVerifier);

    const expiresAt = new Date(
        Date.now() + OAUTH_TRANSACTION_DURATION
    );

    await OAuthTransaction.create({
        stateHash: hashToken(state),
        browserBindingHash: hashToken(browserBinding),
        nonce,
        codeVerifier,
        expiresAt
    });

    return {
        state,
        nonce,
        codeChallenge,
        browserBinding,
        expiresAt
    };
};


// ==================== CONSUME TRANSACTION ====================

export const consumeOAuthTransaction = async (
    state: string,
    browserBinding: string
) => {

    const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

    if (
        !tokenPattern.test(state) ||
        !tokenPattern.test(browserBinding)
    ) {
        return null;
    }

    const transaction = await OAuthTransaction.findOneAndDelete({
        stateHash: hashToken(state),
        browserBindingHash: hashToken(browserBinding),
        expiresAt: {
            $gt: new Date()
        }
    }).select("+codeVerifier");

    if (!transaction) {
        return null;
    }

    return {
        nonce: transaction.nonce,
        codeVerifier: transaction.codeVerifier
    };
};