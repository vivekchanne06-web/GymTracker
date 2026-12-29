import { useState } from "react";
import { request, useAction, useRead, signOut } from "../api/client";
import { Buddy, State } from "../components/ui/Kit";
import { FitnessGoal, type IProfile } from "../types/profile.types";
import { Equipment } from "../types/exercise.types";
import Consent from "./Consent";
export type Preferences = {
    timezone: string;
    units: string;
    defaultRestSeconds: number;
    restDays: number[];
    preferredSplit?: string;
};
export type Athlete = Partial<IProfile> & {
    trainingExperience?: string;
    previousStrength?: string;
    availableEquipment?: string[];
    lifestyle?: string;
    activityLevel?: string;
    trainingPreferences?: string;
    preferences?: Preferences;
};
export type SetupData = {
    profile: Athlete | null;
    onboardingCompleted: boolean;
    measurement?: { weight?: number };
};
const steps = [
    "Meet Buddy",
    "About you",
    "Your goals",
    "Experience",
    "Body measurements",
    "Previous strength",
    "Equipment",
    "Training frequency",
    "Your schedule",
    "Activity and recovery",
    "Optional AI",
    "Choose a starting point",
    "Review",
];
export function Gear({ profile: p }: { profile: Athlete }) {
    return (
        <fieldset>
            <legend>Available equipment</legend>
            <div className="row13">
                {Object.values(Equipment).map((v) => (
                    <label key={v}>
                        <input
                            type="checkbox"
                            name="availableEquipment"
                            value={v}
                            defaultChecked={p.availableEquipment?.includes(v)}
                        />
                        {v}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
export default function Setup({ data }: { data: SetupData }) {
    const [p, set] = useState<Athlete>(data.profile || {}),
        [step, go] = useState(p.height && p.name && p.dateOfBirth ? (p.fitnessGoals?.length ? 3 : 2) : 0),
        a = useAction();
    const templates = useRead<{ id: string; name: string }[]>(step === 11 ? "/workout-templates" : null);
    const [plan, choose] = useState(""),
        [saved, save] = useState(!!data.measurement);
    return (
        <main className="setup app-content stack mx-auto max-w-xl p-4">
            <div className="between">
                <strong className="row13">
                    <img width="32" src="/favicon.svg" alt="" />
                    GymTracker
                </strong>
                <button
                    onClick={() =>
                        a.run(async () => {
                            await request("/auth/logout", "POST");
                            signOut();
                        })
                    }
                >
                    Sign out
                </button>
            </div>
            <progress aria-label="Setup" className="w-full" max={steps.length} value={step + 1} />
            <small>
                Step {step + 1} of {steps.length}
            </small>
            <h1>{steps[step]}</h1>
            <form
                key={step}
                className="fields panel"
                onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    a.run(async () => {
                        if (step === 12) {
                            await request("/onboarding/complete", "POST");
                            location.replace(plan === "coach" ? "/coach?program=1" : plan ? "/plans" : "/");
                            return;
                        }
                        if (step === 4) {
                            if (f.get("weight")) {
                                await request("/body-measurements", "POST", {
                                    weight: Number(f.get("weight")),
                                });
                                save(true);
                            }
                        } else if (step === 11 && !plan) {
                            const id = String(f.get("template") || "");
                            if (id && id !== "build" && id !== "coach") {
                                await request("/workout-templates/" + id + "/copy", "POST", {});
                            }
                            choose(id);
                        } else if (step !== 10 && step !== 11) {
                            const body: Record<string, unknown> = {};
                            for (const [k, v] of f)
                                if (v)
                                    body[k] = ["fitnessGoals", "availableEquipment"].includes(k)
                                        ? f.getAll(k)
                                        : ["height", "trainingDaysPerWeek"].includes(k)
                                          ? Number(v)
                                          : v;
                            if (step === 2 && !body.fitnessGoals) throw Error("Select a goal.");
                            if (step === 1) {
                                body.preferences = { timezone: body.timezone };
                                delete body.timezone;
                            }
                            if (step === 8) {
                                body.preferences = {
                                    preferredSplit: body.preferredSplit,
                                    restDays: f.getAll("restDays").map(Number),
                                };
                                delete body.preferredSplit;
                                delete body.restDays;
                            }
                            if (Object.keys(body).length)
                                set(
                                    (await request<SetupData>("/onboarding", "PATCH", body)).data.profile ||
                                        {},
                                );
                        }
                        go(step + 1);
                    });
                }}
            >
                {step === 0 && (
                    <>
                        <Buddy />
                        <p>
                            Let’s personalize your journal. You can skip optional questions and change your
                            preferences later.
                        </p>
                    </>
                )}
                {step === 1 && (
                    <>
                        <label>
                            Name
                            <input required name="name" defaultValue={p.name} />
                        </label>
                        <label>
                            Date of birth
                            <input
                                required
                                name="dateOfBirth"
                                type="date"
                                defaultValue={p.dateOfBirth?.slice(0, 10)}
                            />
                        </label>
                        <label>
                            Height (cm)
                            <input
                                required
                                name="height"
                                type="number"
                                min="1"
                                max="300"
                                defaultValue={p.height}
                            />
                        </label>
                        <label>
                            Time zone
                            <input
                                required
                                name="timezone"
                                defaultValue={
                                    p.dateOfBirth
                                        ? p.preferences?.timezone
                                        : Intl.DateTimeFormat().resolvedOptions().timeZone
                                }
                            />
                        </label>
                    </>
                )}
                {step === 2 &&
                    Object.values(FitnessGoal).map((g) => (
                        <label key={g}>
                            <input
                                type="checkbox"
                                name="fitnessGoals"
                                value={g}
                                defaultChecked={p.fitnessGoals?.includes(g)}
                            />
                            {g}
                        </label>
                    ))}
                {step === 3 &&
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
                {step === 4 &&
                    (saved ? (
                        <p>Measurement already saved. Manage entries from Profile.</p>
                    ) : (
                        <label>
                            Weight (kg, optional)
                            <input name="weight" type="number" min="1" step="any" />
                        </label>
                    ))}
                {step === 5 && (
                    <label>
                        Optional lifting background (self-reported only)
                        <textarea name="previousStrength" defaultValue={p.previousStrength} />
                    </label>
                )}
                {step === 6 && <Gear profile={p} />}
                {step === 7 && (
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
                {step === 8 && (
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
                {step === 9 && (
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
                {step === 10 && <Consent />}
                {step === 11 &&
                    (plan ? (
                        <p>Continue to Plan after setup to customize and activate.</p>
                    ) : (
                        <>
                            <State query={templates} />
                            <label>
                                Copy an inactive template
                                <select name="template">
                                    <option value="">Decide later</option>
                                    <option value="build">Build my own</option>
                                    <option value="coach">Review an AI proposal after setup</option>
                                    {templates.data?.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </>
                    ))}
                {step === 12 && (
                    <>
                        <Buddy celebrate />
                        <p>
                            Early recommendations may need more recorded workouts to estimate your strength.
                        </p>
                        <p>
                            {p.name} · {p.height} cm · {p.dateOfBirth?.slice(0, 10)}
                        </p>
                        <p>
                            {p.fitnessGoals?.join(", ")} · {p.trainingDaysPerWeek} days per week
                        </p>
                        <p>{p.availableEquipment?.join(", ")}</p>
                        <p>
                            {p.preferences?.timezone} · {p.preferences?.preferredSplit}
                        </p>
                    </>
                )}
                <State query={a} />
                <button className="cta" disabled={a.busy} type="submit">
                    {step === 12 ? "Finish setup" : step === 0 ? "Get started" : "Continue"}
                </button>
                {step > 0 && (
                    <button type="button" disabled={a.busy} onClick={() => go(step - 1)}>
                        Back
                    </button>
                )}
            </form>
        </main>
    );
}
