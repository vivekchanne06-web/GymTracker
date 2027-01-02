import { testerBirthLimit } from "../utils/date";
import { useState } from "react";
import { request, useAction, useRead, signOut } from "../api/client";
import { State } from "../components/ui/Kit";
import { FitnessGoal, type IProfile } from "../types/profile.types";
import { Equipment } from "../types/exercise.types";

export type Preferences = {
    timezone: string;
    units: string;
    defaultRestSeconds: number;
    restDays: number[];
    preferredSplit?: string;
};
export type Athlete = Partial<IProfile> & {
    setupSections?: string[];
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
export default function Setup({ data, onComplete }: { data: SetupData; onComplete: (p: Athlete) => void }) {
    const p = data.profile;
    const account = useRead<{ name: string }>(p?.name ? null : "/users/me");
    const [name, setName] = useState<string>();
    const a = useAction();
    return (
        <main className="setup app-content stack mx-auto max-w-xl p-4">
            <div className="between">
                <strong className="row13">
                    <img width={30} height={30} alt="" src="/favicon.svg" />
                    GymTracker
                </strong>
                <button
                    disabled={a.busy}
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
            <h1>About you</h1>
            <form
                className="fields panel"
                onSubmit={(ev) => {
                    ev.preventDefault();
                    const f = new FormData(ev.currentTarget);
                    void a.run(async () => {
                        const fitnessGoals = f.getAll("fitnessGoals");
                        if (!fitnessGoals.length) throw Error("Choose at least one fitness goal.");
                        await request("/onboarding", "PATCH", {
                            name: String(f.get("name")).trim(),
                            height: Number(f.get("height")),
                            dateOfBirth: f.get("dateOfBirth"),
                            fitnessGoals,
                            preferences: { timezone: f.get("timezone") },
                            setupSection: "about",
                        });
                        const result = await request<Athlete>("/onboarding/complete", "POST");
                        onComplete(result.data);
                    });
                }}
            >
                <label>
                    Name
                    <input
                        name="name"
                        required
                        autoComplete="name"
                        maxLength={100}
                        value={name ?? p?.name ?? account.data?.name ?? ""}
                        onChange={(e) => setName(e.target.value)}
                    />
                </label>
                <div className="setup-pair">
                    <label>
                        Date of birth
                        <input
                            name="dateOfBirth"
                            max={testerBirthLimit()}
                            type="date"
                            required
                            defaultValue={p?.dateOfBirth?.slice(0, 10)}
                        />
                    </label>
                    <label>
                        Height (cm)
                        <input
                            name="height"
                            type="number"
                            inputMode="decimal"
                            required
                            min={1}
                            max={300}
                            step="any"
                            defaultValue={p?.height}
                        />
                    </label>
                </div>
                <fieldset>
                    <legend>Fitness goals</legend>
                    <div className="setup-goals">
                        {Object.values(FitnessGoal).map((g) => (
                            <label key={g}>
                                <input
                                    type="checkbox"
                                    name="fitnessGoals"
                                    value={g}
                                    defaultChecked={p?.fitnessGoals?.includes(g)}
                                />
                                {g}
                            </label>
                        ))}
                    </div>
                </fieldset>
                <label>
                    Time zone
                    <input
                        name="timezone"
                        required
                        defaultValue={
                            (p?.dateOfBirth && p.preferences?.timezone) ||
                            Intl.DateTimeFormat().resolvedOptions().timeZone
                        }
                    />
                </label>
                <State query={a} />
                <button className="cta" type="submit" disabled={a.busy}>
                    Get started
                </button>
            </form>
        </main>
    );
}
