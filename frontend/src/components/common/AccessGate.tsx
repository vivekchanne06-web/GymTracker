import { setUnits } from "../../utils/format";
import { setTimezone } from "../../utils/date";
import { useEffect, useState, type ReactNode } from "react";
import { useTheme } from "../../hooks/useTheme";
import { useRead, clearPrivate, signOut, request } from "../../api/client";
import { baseURL } from "../../api/axios";
import { State } from "../ui/Kit";
import Setup, { type SetupData } from "../../features/Setup";
export default function AccessGate({ children }: { children: ReactNode }) {
    useTheme();
    const [locked, lock] = useState(false);
    const session = useRead<{ userId: string; sessionId: string }>(locked ? null : "/auth/session");
    const setup = useRead<SetupData>(session.data && !locked ? "/onboarding" : null);
    useEffect(() => {
        if (session.data) {
            try {
                const owner = sessionStorage.getItem("gymtracker-owner");
                if (owner !== session.data.userId) clearPrivate();
                sessionStorage.setItem("gymtracker-owner", session.data.userId);
            } catch {
                /* unavailable */
            }
        }
        function reset() {
            clearPrivate();
            lock(true);
        }
        function check() {
            if (document.hidden || !session.data) return;
            request<{ sessionId: string }>("/auth/session")
                .then((r) => {
                    if (r.data.sessionId !== session.data?.sessionId) signOut();
                })
                .catch(() => {});
        }
        window.addEventListener("gymtracker:locked", reset);
        window.addEventListener("pageshow", check);
        document.addEventListener("visibilitychange", check);
        return () => {
            window.removeEventListener("pageshow", check);
            window.removeEventListener("gymtracker:locked", reset);
            document.removeEventListener("visibilitychange", check);
        };
    }, [session.data]);
    if (locked || session.error)
        return (
            <main className="welcome13 stack">
                <div className="photo13">
                    <div className="row13 font-bold">
                        <img width="48" src="/favicon.svg" alt="" />
                        GymTracker
                    </div>
                    <h1>
                        Train smarter.
                        <br />
                        Grow stronger.
                    </h1>
                    <p>Plan sessions, log every set and track your progress.</p>
                    <a className="cta" href={baseURL + "/auth/google"}>
                        Continue with Google
                    </a>
                </div>
                {location.search.includes("error=") && <p role="alert">Sign-in failed. Please try again.</p>}
                <State query={session} />
                <p className="muted">Your journal is private to your account. AI sharing is optional.</p>
                <button onClick={() => location.reload()}>Check session again</button>
            </main>
        );
    if (!setup.data)
        return (
            <main className="welcome13 stack">
                <img src="/favicon.svg" width="64" alt="Opening GymTracker" />
                <State query={setup} />
            </main>
        );
    if (!setup.data.onboardingCompleted) return <Setup data={setup.data} />;
    if (setup.data.profile?.preferences) {
        setTimezone(setup.data.profile.preferences.timezone);
        setUnits(setup.data.profile.preferences.units);
    }
    return children;
}
