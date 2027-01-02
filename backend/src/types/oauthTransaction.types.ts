export interface IOAuthTransaction {
    stateHash: string;
    browserBindingHash: string;
    testerNotice?: string;
    nonce: string;
    codeVerifier: string;
    expiresAt: Date;

    createdAt?: Date;
    updatedAt?: Date;
}