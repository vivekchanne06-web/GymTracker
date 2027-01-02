import { useState } from "react";
import Consent, { type ConsentData } from "./Consent";
import { request, useAction, useRead } from "../api/client";
import { State, Facts } from "../components/ui/Kit";
type Field = { label: string; options: string[] };
type Check = {
    target: unknown;
    form: {
        version: string;
        introduction: string;
        privacy: string;
        fatigue: Field;
        recovery: Field;
        symptoms: { questions: { key: string; label: string }[]; options: string[] };
    };
};
type Row = {
    targets: Record<string, unknown>;
    action: string;
    reason: string;
    limitations: string[];
    safetyNotes: string[];
} & ({ exerciseRef: string; slotIndex: number; optionIndex: number } | { cardioIndex: number; type: string });
type Saved = {
    historyId: string;
    decisionSequence: number;
    decisions: unknown[];
    revision?: {
        generatedAt: string;
        version: number;
        bindings: { exercises: Record<string, string> };
        recommendation: { exercises: Row[]; cardio: Row[]; optionalSuggestions: string[] };
    };
};
const base = "/ai/recommendations";
import { useOnline } from "../hooks/useOnline";
export default function Recommendations() {
    const online=useOnline();
    const [open, toggle] = useState(false),
        [note, say] = useState("");
    const consent = useRead<ConsentData>(open ? "/ai/consent" : null);
    const enabled = consent.data?.state.enabled;
    const check = useRead<Check>(enabled ? "/ai/check-in" : null),
        q = useRead<{ history: Saved | null }>(enabled ? base + "/current" : null),
        a = useAction();
    const f = check.data?.form,
        h = q.data?.history,
        r = h?.revision;
    function answers() {
        if (!f) throw Error("Review consent and complete a fresh check-in.");
        const form = document.querySelector<HTMLFormElement>("#readiness");
        if (!form?.reportValidity()) throw Error("Complete the current check-in.");
        const data = new FormData(form);
        return {
            version: f.version,
            target: check.data?.target,
            fatigue: data.get("fatigue"),
            recovery: data.get("recovery"),
            symptoms: Object.fromEntries(f.symptoms.questions.map(({ key }) => [key, data.get(key)])),
        };
    }
    return (
        <section className="panel">
            <button aria-expanded={open} onClick={() => toggle(!open)}>
                Optional AI targets
            </button>
            {open && (
                <>
                    <State query={consent} />
                    {enabled === false && (
                        <Consent data={consent.data} onChange={consent.reload} onDecline={() => toggle(false)} />
                    )}
                    <State query={check} />
                    <State query={q} />
                    {f && (
                        <form
                            id="readiness"
                            className="fields"
                            onSubmit={(e) => {
                                e.preventDefault();
                                a.run(async () => {
                                    const result = await request<{ reused: boolean }>(base, "POST", {
                                        checkIn: answers(),
                                    });
                                    say(result.data.reused ? "Reused saved targets" : "Targets generated");
                                    q.reload();
                                });
                            }}
                        >
                            <p>{f.introduction}</p>
                            <p>{f.privacy}</p>
                            {[
                                { key: "fatigue", ...f.fatigue },
                                { key: "recovery", ...f.recovery },
                                ...f.symptoms.questions.map((x) => ({ ...x, options: f.symptoms.options })),
                            ].map((x) => (
                                <label key={x.key}>
                                    {x.label}
                                    <select name={x.key} required>
                                        <option value="">Choose</option>
                                        {x.options.map((v) => (
                                            <option key={v}>{v}</option>
                                        ))}
                                    </select>
                                </label>
                            ))}
                            <button disabled={a.busy || !online}>Request workout targets</button>
                        </form>
                    )}
                    <State query={a} />
                    <p role="status">{note}</p>
                    {r && h && (
                        <>
                            {q.response?.cachedAt && <p>Cached {new Date(q.response.cachedAt).toLocaleString()}</p>}
                            <h2>Saved suggestions · {new Date(r.generatedAt).toLocaleDateString()}</h2>
                            <Facts value={r.recommendation.optionalSuggestions} />
                            <details>
                                <summary>Recorded choices</summary>
                                <Facts value={h.decisions} />
                            </details>
                            {[...r.recommendation.exercises, ...r.recommendation.cardio].map((x, i) => {
                                const target =
                                    "exerciseRef" in x
                                        ? {
                                              kind: "exercise",
                                              slotIndex: x.slotIndex,
                                              optionIndex: x.optionIndex,
                                          }
                                        : { kind: "cardio", cardioIndex: x.cardioIndex };
                                return (
                                    <form
                                        key={i}
                                        className="fields"
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const data = new FormData(e.currentTarget),
                                                action = (
                                                    (e.nativeEvent as SubmitEvent)
                                                        .submitter as HTMLButtonElement
                                                ).value;
                                            a.run(async () => {
                                                const decision = {
                                                    version: r.version,
                                                    expectedSequence: h.decisionSequence,
                                                    target,
                                                    action,
                                                    confirmEquipment:
                                                        action === "accept" && data.has("equipment")
                                                            ? true
                                                            : undefined,
                                                    manualTargets:
                                                        action === "override"
                                                            ? Object.fromEntries(
                                                                  [...data]
                                                                      .filter(
                                                                          ([k, v]) => k !== "equipment" && v,
                                                                      )
                                                                      .map(([k, v]) => [k, Number(v)]),
                                                              )
                                                            : undefined,
                                                };
                                                await request(
                                                    base + "/" + h.historyId + "/decisions",
                                                    "POST",
                                                    {
                                                        decision,
                                                        checkIn: action === "reject" ? undefined : answers(),
                                                    },
                                                );
                                                say("Choice saved");
                                                q.reload();
                                            });
                                        }}
                                    >
                                        <h3>
                                            {"exerciseRef" in x
                                                ? r.bindings.exercises[x.exerciseRef]
                                                : x.type}{" "}
                                            · {x.action}
                                        </h3>
                                        <p>{x.reason}</p>
                                        <Facts value={x.targets} />
                                        <Facts value={x.limitations} />
                                        <Facts value={x.safetyNotes} />
                                        <label>
                                            <input type="checkbox" name="equipment" />I confirm the equipment
                                            matches
                                        </label>
                                        <details>
                                            <summary>Modify targets</summary>
                                            {("exerciseRef" in x
                                                ? ["sets", "reps", "restSeconds", "durationSeconds"]
                                                : ["durationSeconds", "distanceKm"]
                                            ).map((k) => (
                                                <label key={k}>
                                                    {k}
                                                    <input type="number" name={k} step="any" />
                                                </label>
                                            ))}
                                            <button disabled={!f || a.busy} value="override">
                                                Save my targets
                                            </button>
                                        </details>
                                        <div className="row13">
                                            <button disabled={!f || a.busy} value="accept">
                                                Follow
                                            </button>
                                            <button value="reject">Reject</button>
                                        </div>
                                    </form>
                                );
                            })}
                        </>
                    )}
                </>
            )}
        </section>
    );
}
