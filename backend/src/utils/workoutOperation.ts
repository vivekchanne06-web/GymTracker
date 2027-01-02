import { AsyncLocalStorage } from "node:async_hooks";

export const operation = new AsyncLocalStorage<{
    id: string;
    workout: string;
    owner: string;
    signature: string;
    at: Date;
    version: number;
    plan?: string;
}>();

export const workoutTime = () => operation.getStore()?.at ?? new Date();
