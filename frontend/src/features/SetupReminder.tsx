import { useContext } from "react";
import { Link } from "react-router-dom";
import { request, useAction } from "../api/client";
import { SetupProgress, setupSteps } from "./setupProgress";
import type { SetupData } from "./Setup";

export default function SetupReminder({ profile = false }: { profile?: boolean }) {
    const { steps, update } = useContext(SetupProgress);
    const action = useAction();
    if (!steps?.includes("about") || (!profile && steps.includes("later"))) return null;
    const count = setupSteps.filter((step) => steps.includes(step)).length;
    if (count === setupSteps.length) return null;
    if (profile)
        return (
            <Link className="tap" to="/setup">
                Finish setup · {count} of 5 complete
            </Link>
        );
    return (
        <section className="panel setup-reminder">
            <div className="between">
                <strong>Finish setting up GymTracker</strong>
                <small>{count} of 5</small>
            </div>
            <p className="muted">Personalize your training and recommendations.</p>
            <progress className="w-full" value={count} max={5} aria-label="Setup progress" />
            <div className="between">
                <Link className="tap" to="/setup">
                    Continue setup
                </Link>
                <button
                    disabled={action.busy}
                    onClick={() =>
                        action.run(async () => {
                            const r = await request<SetupData>("/onboarding", "PATCH", {
                                setupSection: "later",
                            });
                            update(r.data.profile?.setupSections ?? [...steps, "later"]);
                        })
                    }
                >
                    Later
                </button>
            </div>
            {action.error && <p role="alert">{action.error}</p>}
        </section>
    );
}
