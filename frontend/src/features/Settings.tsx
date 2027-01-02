import { SetupProgress } from "./setupProgress";
import { notify } from "../utils/notify";
import { useContext, useState } from "react";
import { request, useAction, useRead, signOut } from "../api/client";
import { State, Choice } from "../components/ui/Kit";
import Consent from "./Consent";
import { Gear, type Athlete, type SetupData } from "./Setup";
import { confirmAction } from "../utils/confirm";

type Device = { _id: string; userAgent?: string; lastSeenAt: string; createdAt: string };
async function download(section: string) {
    const entries: unknown[] = [];
    let cursor: string | null = null;
    do {
        const result: { entries: unknown[]; nextCursor: string | null } = (
            await request<{ entries: unknown[]; nextCursor: string | null }>(
                "/account/export/" + section + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""),
            )
        ).data;
        entries.push(...result.entries);
        cursor = result.nextCursor;
    } while (cursor);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" }));
    a.download = "gymtracker-" + section + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
export default function Settings() {
    const { onProfile } = useContext(SetupProgress);
    const [preferences, loadPreferences] = useState(false);
    const q = useRead<Athlete>(preferences ? "/profile" : null),
        [open, toggle] = useState(false),
        devices = useRead<Device[]>(open ? "/auth/sessions" : null),
        current = useRead<{ sessionId: string }>(open ? "/auth/session" : null),
        a = useAction();
    const p = q.data,
        prefs = p?.preferences;
    return (
        <div className="stack">
            <details
                className="panel"
                onToggle={(e) => {
                    if (e.currentTarget.open) loadPreferences(true);
                }}
            >
                <summary>Training and preferences</summary>
                <State query={q} />
                {p && prefs && (
                    <form
                        className="fields"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            const fields = Object.fromEntries(
                                [
                                    "trainingExperience",
                                    "trainingPreferences",
                                    "activityLevel",
                                    "lifestyle",
                                    "previousStrength",
                                ]
                                    .filter((k) => f.get(k))
                                    .map((k) => [k, f.get(k)]),
                            );
                            a.run(async () => {
                                const saved = await request<SetupData>("/onboarding", "PATCH", {
                                    ...fields,
                                    availableEquipment: f.getAll("availableEquipment"),
                                    preferences: {
                                        units: f.get("units"),
                                        defaultRestSeconds: Number(f.get("rest")),
                                        timezone: f.get("timezone"),
                                        restDays: f.getAll("restDays").map(Number),
                                        preferredSplit: f.get("split") || undefined,
                                    },
                                });
                                if (saved.data.profile) onProfile?.(saved.data.profile);
                                notify("Preferences saved");
                            });
                        }}
                    >
                        <label>
                            Training experience
                            <input name="trainingExperience" defaultValue={p.trainingExperience} />
                        </label>
                        <label>
                            Routine preferences
                            <input name="trainingPreferences" defaultValue={p.trainingPreferences} />
                        </label>
                        <label>
                            Previous strength (self-reported)
                            <input name="previousStrength" defaultValue={p.previousStrength} />
                        </label>
                        <Gear profile={p} />
                        <label>
                            Daily activity
                            <input name="activityLevel" defaultValue={p.activityLevel} />
                        </label>
                        <label>
                            Lifestyle and recovery
                            <input name="lifestyle" defaultValue={p.lifestyle} />
                        </label>
                        <label>
                            Preferred split
                            <input name="split" defaultValue={prefs.preferredSplit} />
                        </label>
                        <fieldset>
                            <legend>Rest days</legend>
                            <div className="row13">
                                {"Sun Mon Tue Wed Thu Fri Sat".split(" ").map((d, i) => (
                                    <label key={d}>
                                        <input
                                            name="restDays"
                                            type="checkbox"
                                            defaultChecked={prefs.restDays.includes(i)}
                                            value={i}
                                        />
                                        {d}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <Choice
                            name="units"
                            label="Display units"
                            values={["metric", "imperial"]}
                            value={prefs.units}
                        />
                        <label>
                            Time zone
                            <input required name="timezone" defaultValue={prefs.timezone} />
                        </label>
                        <label>
                            Default rest for new exercises (seconds, 0–3600)
                            <input
                                type="number"
                                min="0"
                                max="3600"
                                required
                                name="rest"
                                defaultValue={prefs.defaultRestSeconds}
                            />
                        </label>
                        <button disabled={a.busy}>Save preferences</button>
                    </form>
                )}
            </details>
            <details className="panel consent-settings">
                <summary>AI consent and privacy</summary>
                <Consent />
            </details>
            <h2>Account and data</h2>
            <a className="panel" href="/privacy.html" target="_blank" rel="noreferrer">
                Privacy, storage and terms
            </a>
            <details className="panel" onToggle={(e) => toggle(e.currentTarget.open)}>
                <summary>Signed-in devices</summary>
                <State query={devices} />
                {devices.data?.map((d) => (
                    <section key={d._id}>
                        <p>
                            {d.userAgent || "Device"} ·{" "}
                            {new Date(d.lastSeenAt || d.createdAt).toLocaleString()}
                        </p>
                        {current.data?.sessionId === d._id ? (
                            <b>This session</b>
                        ) : (
                            <button
                                disabled={!current.data}
                                onClick={() =>
                                    a.run(async () => {
                                        if (await confirmAction("Revoke this session?")) {
                                            await request("/auth/sessions/" + d._id, "DELETE");
                                            devices.reload();
                                        }
                                    })
                                }
                            >
                                Revoke
                            </button>
                        )}
                    </section>
                ))}
                <button
                    onClick={() =>
                        a.run(async () => {
                            if (await confirmAction("Sign out on all devices?")) {
                                await request("/auth/logout-all", "POST");
                                signOut();
                            }
                        })
                    }
                >
                    Sign out everywhere
                </button>
            </details>
            <details className="panel">
                <summary>Export private data</summary>
                <p>Downloads include sensitive information. Keep these files private.</p>
                <div className="row13">
                    {[
                        "profile",
                        "programs",
                        "exercises",
                        "workouts",
                        "measurements",
                        "recommendations",
                        "activity",
                        "coach",
                    ].map((k) => (
                        <button key={k} disabled={a.busy} onClick={() => a.run(() => download(k))}>
                            {k}
                        </button>
                    ))}
                </div>
            </details>
            <details className="panel">
                <summary>Delete account</summary>
                <p>Sync and export first. Deletion is permanent. Clear local copies on other devices separately.</p>
                <form
                    className="fields"
                    onSubmit={(e) => {
                        e.preventDefault();
                        const confirmation = new FormData(e.currentTarget).get("confirmation");
                        a.run(async () => {
                            if (await confirmAction("Permanently delete this account and its data?")) {
                                await request("/account", "DELETE", { confirmation });
                                signOut();
                            }
                        });
                    }}
                >
                    <label>
                        Sign in within the last 15 minutes and type DELETE to confirm
                        <input required name="confirmation" pattern="DELETE" />
                    </label>
                    <button className="text-danger">Delete account permanently</button>
                </form>
            </details>
            <State query={a} />
        </div>
    );
}
