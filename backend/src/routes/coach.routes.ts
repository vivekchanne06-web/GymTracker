import { ground, planTopics } from "../services/coach/knowledge.ts";
import { MovementPattern, TrackingType } from "../types/exercise.types.ts";
import { Router } from "express";
import { createHash } from "node:crypto";
import { questions, retrieve } from "../services/coach/catalog.ts";
import { prepare, library } from "../services/coach/context.ts";
import { Entry, remaining, reserve } from "../services/coach/storage.ts";
import { proposal, select, request, splits, type Plan } from "../services/coach/model.ts";
import { requireAIConsent } from "../services/ai/consent.service.ts";
import { AIConsentError } from "../services/ai/consent.policy.ts";
import { AIProviderError } from "../services/ai/provider.ts";
import { createGroqProvider } from "../services/ai/groq.provider.ts";
import { buildBudgetedGroqRequest } from "../services/ai/tokenBudget.ts";
import { getProfile } from "../services/profile.service.ts";
import { buildWorkoutProgramData } from "../services/workoutProgram.service.ts";
import { WorkoutProgram } from "../models/workoutPlan.model.ts";
import { WorkoutPlanSource } from "../types/workoutPlan.types.ts";

const router = Router();
function invalid(): never {
    throw new AIConsentError("INVALID_INPUT");
}
function strict(body: unknown, keys: string[]) {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).some((k) => !keys.includes(k))
    )
        invalid();
}
router.use((req, res, next) => {
    if (Object.keys(req.query).length) invalid();
    next();
});
router.get("/categories", (_, res) =>
    res.json({ success: true, data: [...new Set(questions.map((q) => q.category))] }),
);
router.get("/questions", (_, res) =>
    res.json({ success: true, data: questions.map(({ action, topics, ...q }) => q) }),
);
router.get("/quota", async (req, res) => {
    const { owner } = await requireAIConsent(req.auth!.userId);
    res.json({ success: true, data: { remaining: await remaining(owner), windowHours: 24, limit: 5 } });
});
router.get("/history/:question", async (req, res) => {
    const { owner, revision } = await requireAIConsent(req.auth!.userId);
    const question = req.params.question;
    if (question !== "program" && !questions.some((q) => q.id === question)) invalid();
    const data = await Entry.find(
        { userId: owner, revision, question, result: { $exists: true }, expires: { $gt: new Date() } },
        "result state createdAt",
    )
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();
    res.json({ success: true, data });
});
function parsePlan(body: Plan) {
    strict(body, ["mode", "split", "days", "minutes", "avoid", "preferred"]);
    for (const patterns of [body.avoid, body.preferred]) {
        if (
            patterns !== undefined &&
            (!Array.isArray(patterns) ||
                patterns.length > 12 ||
                patterns.some((x) => !Object.values(MovementPattern).includes(x as MovementPattern)))
        )
            invalid();
    }
    if (body.avoid?.some((x) => body.preferred?.includes(x))) invalid();
    if (
        !splits.includes(body.split) ||
        !["rotation", "flexible-weekly"].includes(body.mode) ||
        !Number.isInteger(body.days) ||
        body.days < 1 ||
        body.days > 7 ||
        ![20, 30, 45, 60, 90].includes(body.minutes)
    )
        invalid();
    return body;
}
router.post(["/answers", "/proposals"], async (req, res) => {
    const consent = await requireAIConsent(req.auth!.userId);
    const { owner, revision } = consent;
    const plan = req.path.toLowerCase().replace(/\/$/, "") === "/proposals" ? parsePlan(req.body) : undefined;
    if (!plan) strict(req.body, ["question", "exerciseSlug"]);
    const q = questions.find((q) => q.id === (plan ? "start" : req.body.question));
    const slug = req.body.exerciseSlug;
    if (
        !q ||
        (slug !== undefined &&
            (q.category !== "strength" || typeof slug !== "string" || !/^[a-z0-9-]{1,100}$/.test(slug)))
    )
        invalid();
    const question = plan ? "program" : q.id;
    const facts = await prepare(owner, q, slug);
    const sources = q.ai ? retrieve(plan ? planTopics(plan.split) : q.topics) : [];
    const profile = plan ? await getProfile(owner) : null;
    const choices = profile
        ? (await library(profile)).filter(
              (e) =>
                  Object.values(TrackingType).includes(e.trackingType) &&
                  (!plan?.avoid?.length || (e.movementPattern && !plan.avoid.includes(e.movementPattern))) &&
                  (plan?.split !== "cardio" || e.exerciseType === "Cardio") &&
                  (plan?.split !== "calisthenics" || e.equipment === "Bodyweight") &&
                  (e.difficulty !== "Advanced" ||
                      /^(advanced|experienced)$/i.test(profile.trainingExperience ?? "")),
          )
        : undefined;
    const key = createHash("sha256")
        .update(JSON.stringify({ owner, revision, question, plan, facts, choices, sources, q }))
        .digest("hex");
    await requireAIConsent(owner, consent);
    const previous = await Entry.findOne({ key }).lean();
    if (previous && +previous.expires! > Date.now()) {
        if (!previous.result)
            return res.status(409).json({ success: false, message: "Request in progress." });
        return res.json({
            success: true,
            reused: true,
            id: previous._id,
            state: previous.state,
            data: previous.result,
        });
    }
    if (previous) await Entry.deleteOne({ _id: previous._id });
    let entry;
    try {
        entry = await Entry.create({
            key,
            userId: owner,
            revision,
            question,
            state: "pending",
            expires: new Date(Date.now() + 120000),
        });
    } catch (error) {
        if ((error as { code: number }).code === 11000)
            return res.status(409).json({ success: false, message: "Request in progress." });
        throw error;
    }
    try {
        const data = {
            ...facts,
            question,
            sources,
            generatedAt: new Date(),
            safety: "Stop for concerning symptoms and seek professional care. Seek emergency help for severe symptoms.",
        };
        let result: Record<string, unknown> = { ...data };
        if ("blocked" in facts && facts.blocked) {
            result.answer =
                "Check your profile and resolve any recent discomfort with a qualified professional before requesting guidance.";
            if (plan) return res.status(422).json({ success: false, data: result });
        } else if (q.ai) {
            const actions = [
                q.action,
                ...sources.map((s) => s.summary),
                "Review more comparable observations before drawing conclusions.",
            ];
            // Keep local exercise identifiers and dates out of personal strength history.
            const evidence = JSON.parse(
                JSON.stringify(facts.evidence, (k, v) =>
                    ["exercise", "date", "weekly"].includes(k) ? undefined : v,
                ),
            );
            if (evidence.weeklyTarget && evidence.days === 0)
                actions.push("Log a complete training week to compare with your schedule.");
            if (evidence.rpe == null && evidence.workingSets)
                actions.push(
                    "Record perceived effort on working sets to make future comparisons more informative.",
                );
            if (evidence.onboarding?.experience?.toLowerCase().includes("beginner"))
                actions.push("Practice familiar movements before increasing difficulty.");
            if (evidence.muscles && evidence.days)
                for (const m of evidence.muscles.filter((m: { days: number }) => !m.days).slice(0, 3))
                    actions.push(
                        "Check whether " +
                            m.muscle +
                            " work is missing from the logs or intentionally outside your current goal.",
                    );
            if (["add", "balance", "neglect"].includes(q.id) && evidence.days) {
                for (const option of evidence.options ?? []) {
                    if (/^[a-z0-9-]{1,80}$/.test(option.slug))
                        actions.push(
                            "If recovered, consider " +
                                option.slug +
                                " for " +
                                option.primaryMuscles.join(", ") +
                                " after checking indirect work and your goals.",
                        );
                }
            }
            // Options are already represented in bounded actions or the filtered proposal choices.
            delete evidence.options;
            const input = request(
                {
                    question: plan ? "Build a workout program" : q.text,
                    evidence,
                    ...(plan ? { knowledge: sources.map((s) => s.summary) } : { actions }),
                },
                plan,
                choices,
            );
            try {
                if (plan && !choices?.length)
                    return res.status(422).json({ success: false, message: "No compatible exercises." });
                buildBudgetedGroqRequest(input);
                const provider = createGroqProvider();
                await reserve(owner);
                await requireAIConsent(owner, consent);
                const { output, usage, latencyMs } = await provider.generateStructured(input);
                await requireAIConsent(owner, consent);
                const suggestedActions = plan ? [] : select(output, actions);
                const suggestion = plan
                    ? { proposal: await proposal(owner, output, plan, choices!) }
                    : { suggestedActions, guidance: ground(suggestedActions, sources) };
                result = {
                    ...data,
                    ...suggestion,
                    usage,
                    latencyMs,
                    interpretation: "AI-selected suggestions",
                };
            } catch (error) {
                if (error instanceof AIConsentError) throw error;
                if (error instanceof AIProviderError && error.code === "RATE_LIMITED")
                    return res
                        .status(429)
                        .json({
                            success: false,
                            message: "Generation allowance exhausted. Continue manually.",
                        });
                await requireAIConsent(owner, consent);
                return res.status(plan ? 503 : 200).json({
                    success: !plan,
                    data: { ...data, fallback: true, message: "AI unavailable. Continue manually." },
                });
            }
        }
        await requireAIConsent(owner, consent);
        const state = result.proposal ? "proposed" : "answered";
        const saved = await Entry.updateOne(
            { _id: entry._id, state: "pending" },
            { $set: { state, result, expires: new Date(Date.now() + 7 * 86400000) } },
        );
        if (!saved.modifiedCount) throw new AIConsentError("STATE_CHANGED");
        res.status(201).json({ success: true, id: entry._id, state, data: result });
    } finally {
        await Entry.deleteOne({ _id: entry._id, state: "pending" });
    }
});
router.post("/proposals/:id/decision", async (req, res) => {
    const consent = await requireAIConsent(req.auth!.userId);
    const { owner, revision } = consent;
    strict(req.body, ["decision"]);
    const decision = req.body.decision;
    if (!["accept", "reject"].includes(decision) || !/^[a-f0-9]{24}$/.test(req.params.id)) invalid();
    const filter = {
        _id: req.params.id,
        userId: owner,
        revision,
        state: "proposed",
        expires: { $gt: new Date() },
    };
    const row = await Entry.findOneAndUpdate(filter, {
        state: decision === "reject" ? "rejected" : "accepting",
    });
    if (!row) return res.status(404).json({ success: false, message: "No pending proposal." });
    if (decision === "reject") return res.json({ success: true, data: { state: "rejected" } });
    try {
        const p = await getProfile(owner);
        const safety = await prepare(owner, questions.find((q) => q.id === "start")!);
        if ("blocked" in safety && safety.blocked) invalid();
        const allowed = new Set(p ? (await library(p)).map((e) => e.slug) : []);
        const draft = await buildWorkoutProgramData(owner, row.result.proposal);
        for (const d of draft.days)
            for (const e of d.exercises)
                for (const o of e.options) if (!allowed.has(o.exerciseSlug)) invalid();
        await requireAIConsent(owner, consent);
        const saved = await WorkoutProgram.create({
            ...draft,
            _id: row._id,
            userId: owner,
            source: WorkoutPlanSource.AI,
            isDraft: true,
        });
        await Entry.updateOne({ _id: row._id }, { state: "accepted" });
        res.status(201).json({ success: true, data: saved });
    } catch (error) {
        await Entry.updateOne({ _id: row._id, state: "accepting" }, { state: "proposed" });
        throw error;
    }
});
export default router;
