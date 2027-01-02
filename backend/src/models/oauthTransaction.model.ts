import mongoose, { Schema } from "mongoose";

import type {
    IOAuthTransaction
} from "../types/oauthTransaction.types.ts";

const oauthTransactionSchema = new Schema<IOAuthTransaction>(
    {
        stateHash: {
            type: String,
            required: true,
            unique: true,
            match: /^[a-f0-9]{64}$/
        },
        browserBindingHash: {
            type: String,
            required: true,
            match: /^[a-f0-9]{64}$/
        },
        testerNotice: String,
        nonce: {
            type: String,
            required: true
        },
        codeVerifier: {
            type: String,
            required: true,
            select: false
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true
    }
);

oauthTransactionSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

const OAuthTransaction = mongoose.model<IOAuthTransaction>(
    "OAuthTransaction",
    oauthTransactionSchema
);

export default OAuthTransaction;