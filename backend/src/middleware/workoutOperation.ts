import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import WorkoutSession from "../models/workoutSession.model.ts";
import { operation } from "../utils/workoutOperation.ts";

// One operation namespace per workout. Only the existing authenticated routes
// perform mutations. Their normal validation and optimistic saves still apply.
export const workoutOperation: RequestHandler = async (req, res, next) => {
    const meta = req.body?.sync;
    if (!meta) return next();
    const { owner, workout, id, at, plan } = meta;
    const start = req.path === "/start";
    const version = start ? -1 : req.body.version;
    if (owner !== req.auth!.userId) {
        res.status(403).json({ message: "Sign in to the original account" });
        return;
    }
    if (
        Object.keys(meta).some(k => !["owner", "workout", "id", "at", "plan"].includes(k)) ||
        typeof workout !== "string" ||
        !/^[a-f0-9]{24}$/.test(workout) ||
        typeof id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(id) ||
        !Number.isSafeInteger(at) ||
        at < Date.UTC(2020, 0) ||
        at > Date.now() + 300000 ||
        (!start &&
            (!req.path.startsWith("/" + workout + "/") || !Number.isSafeInteger(version) || version < 0)) ||
        (start && (req.get("Idempotency-Key") !== workout || !req.body.mode))
    ) {
        res.status(400).json({ message: "Invalid workout operation" });
        return;
    }
    // Bind the receipt to the entire command (including revision and event time).
    const signature = createHash("sha256")
        .update(JSON.stringify([req.method, req.path, req.body]))
        .digest("hex");
    const current = await WorkoutSession.findOne({ _id: workout, userId: owner }).select("+receipts").lean();
    const receipt = current?.receipts?.find((item) => item.id === id);
    if (current && receipt?.signature === signature) {
        const { receipts: _, ...data } = current;
        res.json({ success: true, data });
        return;
    }
    if (
        receipt ||
        (start
            ? current
            : !current ||
              current.__v !== version ||
              current.status !== "In Progress" ||
              at < current.startedAt.getTime())
    ) {
        res.status(409).json({ message: "Workout changed on another device or operation was reused" });
        return;
    }
    // A concurrent request may have completed the same lifecycle transition
    // between the preflight read and the controller. Require our own receipt.
    const json = res.json.bind(res);
    res.json = (body) => {
        if (!body?.success) return json(body);
        const { receipts, ...data } = body.data;
        if (
            !receipts?.some(
                (r: { id: string; signature: string }) => r.id === id && r.signature === signature,
            )
        ) {
            res.status(409);
            return json({ message: "Workout changed during synchronization" });
        }
        return json({ ...body, data });
    };
    delete req.body.sync;
    operation.run({ owner, workout, id, signature, version, at: new Date(at), plan }, next);
};
