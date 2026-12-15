export interface IOAuthTransaction {
    stateHash: string;
    browserBindingHash: string;
    nonce: string;
    codeVerifier: string;
    expiresAt: Date;

    createdAt?: Date;
    updatedAt?: Date;
}