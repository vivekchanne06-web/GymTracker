import { SetupProgress } from "../../features/setupProgress";
import { lockJournal, storageError, expired, owner } from "../../offline/store";
import { setUnits } from "../../utils/format";
import { setTimezone } from "../../utils/date";
import { useEffect, useState, type ReactNode } from "react";
import { useTheme } from "../../hooks/useTheme";
import { useRead, clearPrivate, signOut, request } from "../../api/client";
import Welcome from "./Welcome";
import { State } from "../ui/Kit";
import Setup, { type SetupData, type Athlete } from "../../features/Setup";
export default function AccessGate({ children }: { children: ReactNode }) {
    useTheme();
    const [completed, finish] = useState<Athlete>();
    const [steps, update] = useState<string[]>();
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
            void lockJournal().catch(storageError);
            clearPrivate();
            lock(true);
        }
        function check() {
            if (document.hidden || !session.data || !owner) return;
            if (expired()) return reset();
            request<{ sessionId: string; userId: string }>("/auth/session")
                .then((r) => {
                    if (
                        r.data.userId !== session.data?.userId ||
                        (session.data.sessionId !== "offline" && r.data.sessionId !== session.data.sessionId)
                    )
                        signOut();
                })
                .catch(() => {});
        }
        const interval = setInterval(() => {
            if (expired()) reset();
        }, 30000);
        window.addEventListener("gymtracker:locked", reset);
        window.addEventListener("online", check);
        window.addEventListener("pageshow", check);
        document.addEventListener("visibilitychange", check);
        return () => {
            clearInterval(interval);
            window.removeEventListener("online", check);
            window.removeEventListener("pageshow", check);
            window.removeEventListener("gymtracker:locked", reset);
            document.removeEventListener("visibilitychange", check);
        };
    }, [session.data]);
    if (locked || session.error)
        return (
            <main className="welcome13 stack">
                <Welcome />
                <a href="/privacy.html" target="_blank" rel="noreferrer">
                    Privacy and terms (draft)
                </a>
                {location.search.includes("error=") && <p role="alert">Sign-in failed. Please try again.</p>}
                <State query={session} />
                <p className="muted">
                    Your journal is private to your account. Sign in again to sync device workouts. AI sharing
                    is optional.
                </p>
                <button className="session-check" onClick={() => location.reload()}>
                    Check session again
                </button>
            </main>
        );
    if (!setup.data)
        return (
            <main className="welcome13 stack">
                <img src="/favicon.svg" width="64" alt="Opening GymTracker" />
                <State query={setup} />
            </main>
        );
    if (!setup.data.onboardingCompleted && !completed)
        return (
            <Setup
                data={setup.data}
                onComplete={(profile) => {
                    window.history.replaceState(null, "", "/");
                    finish(profile);
                }}
            />
        );
    const profile = completed ?? setup.data.profile;
    if (profile?.preferences) {
        setTimezone(profile.preferences.timezone);
        setUnits(profile.preferences.units);
    }
    return (
        <SetupProgress.Provider value={{ steps: steps ?? profile?.setupSections, update, onProfile: finish }}>
            {children}
        </SetupProgress.Provider>
    );
}
