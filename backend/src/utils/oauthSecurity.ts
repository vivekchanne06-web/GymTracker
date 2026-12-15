import {
    randomBytes,
    createHash,
    timingSafeEqual
} from "node:crypto";


// ==================== RANDOM TOKEN ====================

export const generateSecureToken = (): string => {
    return randomBytes(32).toString("base64url");
};


// ==================== OAUTH STATE ====================

export const generateOAuthState = (): string => {
    return generateSecureToken();
};


// ==================== OAUTH NONCE ====================

export const generateOAuthNonce = (): string => {
    return generateSecureToken();
};


// ==================== PKCE ====================

export const generateCodeVerifier = (): string => {
    return generateSecureToken();
};

export const generateCodeChallenge = (
    verifier: string
): string => {
    return createHash("sha256")
        .update(verifier)
        .digest("base64url");
};


// ==================== SECURE COMPARISON ====================

export const secureCompare = (
    first: string,
    second: string
): boolean => {
    const firstBuffer = Buffer.from(first);
    const secondBuffer = Buffer.from(second);

    if (firstBuffer.length !== secondBuffer.length) {
        return false;
    }

    return timingSafeEqual(firstBuffer, secondBuffer);
};


// ==================== TOKEN HASHING ====================

export const hashToken = (token: string): string => {
    return createHash("sha256")
        .update(token)
        .digest("hex");
};