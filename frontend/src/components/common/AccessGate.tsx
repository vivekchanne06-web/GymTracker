import {
    useEffect,
    useState,
    type ReactNode,
    type FormEvent
} from "react";

import api from "../../api/axios";
import { useTheme } from "../../hooks/useTheme";
import {
    getErrorMessage,
    getErrorStatus
} from "../../utils/apiError";

import Input from "../ui/Input";
import Button from "../ui/Button";
import Card from "../ui/Card";


export default function AccessGate({
    children
}: {
    children: ReactNode
}) {
    useTheme();

    const [locked, setLocked] = useState(true);
    const [checking, setChecking] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");


    // ==================== CHECK EXISTING SESSION ====================

    useEffect(() => {

        let active = true;

        api.get("/auth/session")
            .then(() => {
                if (active) setLocked(false);
            })
            .catch(err => {

                if (!active) return;

                setLocked(true);

                if (getErrorStatus(err) !== 401) {
                    setError(getErrorMessage(err));
                }

            })
            .finally(() => {
                if (active) setChecking(false);
            });


        const lock = () => setLocked(true);

        window.addEventListener(
            "gymtracker:locked",
            lock
        );

        return () => {

            active = false;

            window.removeEventListener(
                "gymtracker:locked",
                lock
            );

        };

    }, []);


    // ==================== LOGIN ====================

    async function unlock(
        event: FormEvent<HTMLFormElement>
    ) {

        event.preventDefault();

        if (busy) return;

        setError("");

        const pin = String(
            new FormData(event.currentTarget).get("pin") ?? ""
        );

        if (!/^\d{4}$/.test(pin)) {

            setError("Enter a valid 4-digit PIN.");

            return;

        }

        setBusy(true);

        try {

            await api.post("/auth/login", { pin });

            // Confirm that the session cookie works
            await api.get("/auth/session");

            setLocked(false);

        } catch (err) {

            setError(getErrorMessage(err));

        } finally {

            setBusy(false);

        }

    }


    // ==================== LOADING ====================

    if (checking) {

        return (

            <main className="ambient-background grid min-h-dvh place-items-center p-4">

                <p className="text-text-secondary">
                    Opening GymTracker...
                </p>

            </main>

        );

    }


    // ==================== AUTHENTICATED ====================

    if (!locked) return children;


    // ==================== PIN SCREEN ====================

    return (

        <main className="ambient-background grid min-h-dvh place-items-center p-4">

            <Card className="w-full max-w-sm space-y-4">

                <h1 className="text-2xl font-bold">
                    Unlock GymTracker
                </h1>

                <p className="text-text-secondary">
                    Enter your 4-digit PIN to continue.
                </p>

                <form
                    className="space-y-4"
                    onSubmit={unlock}
                >

                    <Input
                        autoFocus
                        required
                        name="pin"
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        minLength={4}
                        maxLength={4}
                        autoComplete="current-password"
                        label="Enter PIN"
                        placeholder="••••"
                        className="text-center text-2xl tracking-[0.5em]"
                        error={error}
                        disabled={busy}
                    />

                    <Button
                        type="submit"
                        loading={busy}
                        className="w-full"
                    >
                        Unlock
                    </Button>

                </form>

            </Card>

        </main>

    );

}