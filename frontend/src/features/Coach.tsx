import { useOnline } from "../hooks/useOnline";
import { useState } from "react";
import { History } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { request, useAction, useRead, type Envelope } from "../api/client";
import { State, Facts, Choice } from "../components/ui/Kit";
import Consent, { type ConsentData } from "./Consent";
import { Days } from "../pages/WorkoutPlansPage";
import type { ComponentProps } from "react";
import type { Athlete } from "./Setup";
type Question = { id: string; category: string; text: string };
type Answer = {
    answer?: string;
    message?: string;
    generatedAt: string;
    question: string;
    evidence: unknown;
    sources: {
        url: string;
        title: string;
        organization: string;
        publicationDate: string;
        limitations: string;
        summary: string;
    }[];
    suggestedActions?: string[];
    safety: string;
    proposal?: ComponentProps<typeof Days> & { name: string; schedule: unknown };
};
const base = "/ai/coach/";
export default function Coach() {
    const online = useOnline();
    const navigate = useNavigate();
    const consent = useRead<ConsentData>("/ai/consent"),
        enabled = consent.data?.state.enabled;
    const questions = useRead<Question[]>(base + "questions"),
        quota = useRead<{ limit: number; remaining: number; windowHours: number }>(
            enabled ? base + "quota" : null,
            true,
        ),
        a = useAction();
    const [category, expand] = useState("");
    const [history, show] = useState(false),
        [program, plan] = useState(location.search.includes("program=1")),
        [answer, set] = useState<Envelope<Answer>>(),
        [key, select] = useState(""),
        [message, say] = useState("");
    const previous = useRead<{ _id: string; result: Answer; state: string }[]>(
        enabled && history && key ? base + "history/" + key : null,
    );
    const profile = useRead<Athlete>(program ? "/profile" : null);
    const categories: Record<string, string> = {
        body: "Body composition",
        strength: "Strength and performance",
        workout: "Workout analysis",
        recovery: "Recovery and fatigue",
        progress: "Progress and goals",
        general: "Fitness and nutrition",
    };
    const catalog = (questions.data || []).map((q) => ({
            ...q,
            category: q.category === "onboarding" ? "progress" : q.category,
        })),
        result = answer?.data;
    function ask(path: string, data: unknown) {
        say("");
        a.run(async () => {
            try {
                set(await request<Answer>(base + path, "POST", data));
            } catch (e) {
                consent.reload();
                throw e;
            } finally {
                quota.reload();
            }
        });
    }
    return (
        <div className="stack coach">
            <div className="between">
                <h1>Your AI coach</h1>
                {!online && <p>Reconnect to request new coaching.</p>}
                <button
                    aria-label="Answer history"
                    aria-pressed={history}
                    onClick={() => {
                        show(!history);
                        set(undefined);
                        plan(false);
                    }}
                >
                    <History />
                </button>
            </div>
            <State query={consent} />
            <State query={questions} />
            {!quota.data && <State query={quota} />}
            {quota.data && (
                <strong className="quota" role="status">
                    {quota.data.remaining} of {quota.data.limit} generations available · rolling{" "}
                    {quota.data.windowHours}h
                </strong>
            )}
            {quota.data?.remaining === 0 && (
                <p role="status">Daily limit reached. You can still review saved answers in history.</p>
            )}
            {enabled === false && <Consent data={consent.data} onChange={consent.reload} onDecline={() => navigate("/workout")} />}
            <State query={a} />
            <p role="status">{message}</p>
            {result ? (
                <>
                    <div className="question cta ml-auto max-w-[90%]">
                        {catalog.find((q) => q.id === result.question)?.text || "Program proposal"}
                    </div>
                    <section className="panel">
                        <strong>
                            {answer.reused ? "Saved answer · " : ""}
                            {new Date(result.generatedAt).toLocaleString()}
                        </strong>
                        <p>{result.answer}</p>
                        {result.message && <p role="alert">{result.message}</p>}
                        <Facts value={result.suggestedActions} />
                        {result.proposal && (
                            <>
                                <h2>{result.proposal.name}</h2>
                                <Facts value={result.proposal.schedule} />
                                <Days days={result.proposal.days} />
                                {answer.state === "proposed" ? (
                                    ["accept", "reject"].map((decision) => (
                                        <button
                                            key={decision}
                                            onClick={() =>
                                                a.run(async () => {
                                                    await request(
                                                        base + "proposals/" + answer.id + "/decision",
                                                        "POST",
                                                        { decision },
                                                    );
                                                    say(
                                                        decision === "accept"
                                                            ? "Inactive draft saved. Edit in Plan."
                                                            : "Proposal rejected.",
                                                    );
                                                    set(undefined);
                                                    plan(false);
                                                    previous.reload();
                                                })
                                            }
                                        >
                                            {decision === "accept"
                                                ? "Accept as inactive draft"
                                                : "Reject proposal"}
                                        </button>
                                    ))
                                ) : (
                                    <p>{answer.state}</p>
                                )}
                                <Link className="tap" to="/plans">
                                    Go to Plan
                                </Link>
                            </>
                        )}
                        <details>
                            <summary>Supporting data</summary>
                            <Facts value={result.evidence} />
                        </details>
                        {!!result.sources?.length && (
                            <details>
                                <summary>Scientific references</summary>
                                {result.sources.map((s) => (
                                    <article key={s.url} className="py-3">
                                        <b>{s.title}</b>
                                        <p>
                                            {s.organization} · {s.publicationDate}
                                        </p>
                                        <p>{s.summary}</p>
                                        {/^https:\/\/[a-z0-9.-]+\//i.test(s.url) && (
                                            <a
                                                href={s.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="tap"
                                            >
                                                Read source
                                            </a>
                                        )}
                                    </article>
                                ))}
                            </details>
                        )}
                        <small>{result.safety}</small>
                    </section>
                </>
            ) : history ? (
                <>
                    <h2>Answer history</h2>
                    <label className="fields">
                        Question
                        <select value={key} onChange={(e) => select(e.target.value)}>
                            <option value="">Choose question</option>
                            <option value="program">Program proposals</option>
                            {catalog.map((q) => (
                                <option key={q.id} value={q.id}>
                                    {q.text}
                                </option>
                            ))}
                        </select>
                    </label>
                    <State query={previous} />
                    {previous.data?.length === 0 && <p>No saved answers.</p>}
                    {previous.data?.map((x) => (
                        <button
                            key={x._id}
                            onClick={() => set({ data: x.result, id: x._id, state: x.state, reused: true })}
                        >
                            {new Date(x.result.generatedAt).toLocaleString()}
                        </button>
                    ))}
                </>
            ) : program ? (
                <form
                    className="panel fields"
                    onSubmit={(e) => {
                        e.preventDefault();
                        const f = Object.fromEntries(new FormData(e.currentTarget));
                        ask("proposals", {
                            ...f,
                            days: Number(f.days),
                            minutes: Number(f.minutes),
                            avoid: f.avoid ? [f.avoid] : [],
                        });
                    }}
                >
                    <h2>Propose a program</h2>
                    <p>
                        {[profile.data?.fitnessGoals?.join(", "), profile.data?.trainingExperience,
                            profile.data?.availableEquipment?.join(", ")].filter(Boolean).join(" · ")}
                    </p>
                    <Link className="tap" to="/profile">
                        Edit training profile
                    </Link>
                    <Choice name="mode" label="Schedule" values={["rotation", "flexible-weekly"]} />
                    <Choice
                        name="split"
                        label="Split"
                        values={[
                            "full-body",
                            "push-pull-legs",
                            "upper-lower",
                            "muscle-groups",
                            "custom",
                            "calisthenics",
                            "cardio",
                        ]}
                    />
                    <label>
                        Days
                        <input
                            type="number"
                            min="1"
                            max="7"
                            name="days"
                            required
                            defaultValue={profile.data?.trainingDaysPerWeek}
                        />
                    </label>
                    <Choice name="minutes" label="Minutes" values={["20", "30", "45", "60", "90"]} />
                    <Choice
                        optional
                        name="avoid"
                        label="Movement to avoid"
                        values={[
                            "Squat",
                            "Hinge",
                            "Lunge",
                            "Horizontal Push",
                            "Vertical Push",
                            "Horizontal Pull",
                            "Vertical Pull",
                        ]}
                    />
                    <button disabled={!online || !enabled || a.busy}>Request proposal</button>
                </form>
            ) : (
                <>
                    <h2>Choose a question</h2>
                    <div className="panel coach-questions">
                        {[...new Set(catalog.map((q) => q.category))].map((c) => (
                            <details
                                key={c}
                                open={category === c}
                                onToggle={(e) => {
                                    if (e.currentTarget.open) expand(c);
                                    else expand((old) => (old === c ? "" : old));
                                }}
                            >
                                <summary className="font-bold">{categories[c] || c}</summary>
                                {category === c && (
                                    <div className="stack">
                                        {catalog
                                            .filter((q) => q.category === c)
                                            .map((q) => (
                                                <button
                                                    disabled={!online || !enabled || a.busy}
                                                    key={q.id}
                                                    onClick={() => ask("answers", { question: q.id })}
                                                >
                                                    {q.text}
                                                </button>
                                            ))}
                                    </div>
                                )}
                            </details>
                        ))}
                    </div>
                    <button disabled={!online} onClick={() => plan(true)}>
                        Create a program with AI
                    </button>
                </>
            )}
            {(history || program || result) && (
                <button
                    onClick={() => {
                        show(false);
                        plan(false);
                        set(undefined);
                    }}
                >
                    Back to questions
                </button>
            )}
        </div>
    );
}
