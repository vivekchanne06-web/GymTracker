import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronRight } from "lucide-react";
import { Gear, type SetupData } from "../features/Setup";
import { setupSteps, SetupProgress, type SetupStep } from "../features/setupProgress";
import Consent from "../features/Consent";
import { request, useRead, useAction } from "../api/client";
import { State } from "../components/ui/Kit";

const titles = {
    about: "About you",
    training: "Training preferences",
    equipment: "Equipment",
    personal: "Personalization",
    plan: "Training plan",
};
export default function SetupPage() {
    const data = useRead<SetupData>("/onboarding");
    const [section, select] = useState<SetupStep>();
    const [saved, setSaved] = useState<SetupData>();
    const [weighed, measure] = useState(false);
    const [copied, copy] = useState(false);
    const templates = useRead<{ id: string; name: string }[]>(
        section === "plan" ? "/workout-templates" : null,
    );
    const { update } = useContext(SetupProgress);
    const a = useAction();
    const navigate = useNavigate();
    const current = saved ?? data.data;
    if (!current) return <State query={data} />;
    if (data.response?.cachedAt)
        return (
            <div className="stack">
                <p>Connect to finish setup. Your training log is available offline.</p>
                <Link to="/">Back to Today</Link>
            </div>
        );
    const p = current.profile;
    if (!p?.setupSections?.includes("about")) return <Link to="/profile">Edit your profile</Link>;
    const done = p.setupSections;
    const count = setupSteps.filter((s) => done.includes(s)).length;
    if (!section)
        return (
            <section className="setup stack">
                <h1>{count === 5 ? "Setup complete" : "Finish setup"}</h1>
                {count < 5 && <p>{count} of 5 complete · Choose any section. Each saves separately.</p>}
                <progress aria-label="Setup progress" className="w-full" value={count} max={5} />
                {setupSteps.map((key) =>
                    key === "about" ? (
                        <Link className="between panel" key={key} to="/profile">
                            About you
                            <Check aria-label="Complete" />
                        </Link>
                    ) : (
                        <button key={key} className="between panel" onClick={() => select(key)}>
                            {titles[key]}
                            {done.includes(key) ? <Check aria-label="Complete" /> : <ChevronRight />}
                        </button>
                    ),
                )}
                <Link className="tap" to="/">
                    Back to Today
                </Link>
            </section>
        );
    return (
        <section className="setup stack">
            <h1>{titles[section]}</h1>
            <form
                key={section}
                className="panel fields"
                onSubmit={(event) => {
                    event.preventDefault();
                    const f = new FormData(event.currentTarget);
                    void a.run(async () => {
                        const body: Record<string, unknown> = { setupSection: section };
                        const text = (key: string) => String(f.get(key) ?? "").trim();
                        for (const field of [
                            "trainingExperience",
                            "activityLevel",
                            "previousStrength",
                            "lifestyle",
                        ])
                            if (text(field)) body[field] = text(field);
                        if (section === "training") {
                            if (text("trainingDaysPerWeek"))
                                body.trainingDaysPerWeek = Number(text("trainingDaysPerWeek"));
                            body.preferences = {
                                restDays: f.getAll("restDays").map(Number),
                                preferredSplit: text("preferredSplit") || undefined,
                            };
                        }
                        if (section === "equipment") body.availableEquipment = f.getAll("availableEquipment");
                        if (section === "personal" && !weighed && !current.measurement && text("weight")) {
                            await request("/body-measurements", "POST", { weight: Number(text("weight")) });
                            measure(true);
                        }
                        const plan = text("template");
                        if (
                            section === "plan" &&
                            plan &&
                            !["build", "coach", "freestyle"].includes(plan) &&
                            !copied
                        ) {
                            await request("/workout-templates/" + plan + "/copy", "POST", {});
                            copy(true);
                        }
                        const response = await request<SetupData>("/onboarding", "PATCH", body);
                        setSaved(response.data);
                        update(response.data.profile?.setupSections ?? done);
                        select(undefined);
                        if (plan === "coach") navigate("/coach?program=1");
                        else if (plan && plan !== "freestyle") navigate("/plans");
                    });
                }}
            >
                {section === "training" &&
                    ["Beginner", "Intermediate", "Advanced"].map((g) => (
                        <label key={g}>
                            <input
                                name="trainingExperience"
                                type="radio"
                                defaultChecked={p.trainingExperience === g}
                                value={g}
                            />
                            {g}
                        </label>
                    ))}
                {section === "personal" &&
                    (weighed || current.measurement ? (
                        <Link className="tap" to="/measurements">
                            Manage saved measurements
                        </Link>
                    ) : (
                        <label>
                            Weight (kg, optional)
                            <input name="weight" type="number" min="1" step="any" />
                        </label>
                    ))}
                {section === "personal" && (
                    <label>
                        Optional lifting background (self-reported only)
                        <textarea name="previousStrength" defaultValue={p.previousStrength} />
                    </label>
                )}
                {section === "equipment" && <Gear profile={p} />}
                {section === "training" && (
                    <label>
                        Days per week
                        <input
                            type="number"
                            min="1"
                            max="7"
                            name="trainingDaysPerWeek"
                            defaultValue={p.trainingDaysPerWeek}
                        />
                    </label>
                )}
                {section === "training" && (
                    <>
                        <label>
                            Preferred split
                            <input name="preferredSplit" defaultValue={p.preferences?.preferredSplit} />
                        </label>
                        <fieldset>
                            <legend>Optional fixed rest days</legend>
                            <div className="row13">
                                {"Sun Mon Tue Wed Thu Fri Sat".split(" ").map((d, i) => (
                                    <label key={i}>
                                        <input
                                            type="checkbox"
                                            name="restDays"
                                            value={i}
                                            defaultChecked={p.preferences?.restDays.includes(i)}
                                        />
                                        {d}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    </>
                )}
                {section === "personal" && (
                    <>
                        <label>
                            Daily activity
                            <input name="activityLevel" defaultValue={p.activityLevel} />
                        </label>
                        <label>
                            Lifestyle and recovery
                            <input name="lifestyle" defaultValue={p.lifestyle} />
                        </label>
                    </>
                )}

                {section === "plan" && (
                    <>
                        <State query={templates} />
                        <label>
                            Starting point
                            <select required name="template" defaultValue={copied ? "build" : ""}>
                                <option value="" disabled>
                                    Choose a starting point
                                </option>
                                <option value="freestyle">Train without a plan</option>
                                <option value="build">Build or manage my plan</option>
                                <option value="coach">Review an AI proposal</option>
                                {!copied &&
                                    templates.data?.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            Copy {t.name}
                                        </option>
                                    ))}
                            </select>
                        </label>
                        <p>Templates are copied as drafts. Activate them in Plan when ready.</p>
                        <details>
                            <summary>Optional AI settings</summary>
                            <Consent />
                        </details>
                    </>
                )}
                {a.error && <p role="alert">{a.error}</p>}
                <button className="cta" disabled={a.busy}>
                    Save and continue
                </button>
                <button type="button" disabled={a.busy} onClick={() => select(undefined)}>
                    Back to checklist
                </button>
            </form>
        </section>
    );
}
