import { restricted, notice } from "../config/testers.ts";
import OAuthTransaction from "../models/oauthTransaction.model.ts";

import {
    generateSecureToken,
    generateCodeChallenge,
    hashToken
} from "../utils/oauthSecurity.ts";

import {
    OAUTH_TRANSACTION_DURATION
} from "../config/googleOAuth.ts";


// ==================== CREATE TRANSACTION ====================

export const createOAuthTransaction = async () => {

    const state = generateSecureToken();
    const nonce = generateSecureToken();
    const codeVerifier = generateSecureToken();
    const browserBinding = generateSecureToken();

    const codeChallenge = generateCodeChallenge(codeVerifier);

    const expiresAt = new Date(
        Date.now() + OAUTH_TRANSACTION_DURATION
    );

    await OAuthTransaction.create({
        ...(restricted() && { testerNotice: notice }),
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

    if (!transaction || (restricted() && transaction.testerNotice !== notice)) {
        return null;
    }

    return {
        nonce: transaction.nonce,
        codeVerifier: transaction.codeVerifier
    };
};