import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import api, { setAccessToken } from "../../api/axios";
import { getErrorMessage } from "../../utils/apiError";
import Input from "../ui/Input";
import Button from "../ui/Button";
import Card from "../ui/Card";

export default function AccessGate({children}: {children: ReactNode}) {
    const [locked, setLocked] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        const lock = () => setLocked(true);
        window.addEventListener("gymtracker:locked", lock);
        return () => window.removeEventListener("gymtracker:locked", lock);
    }, []);
    async function unlock(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        const token = String(new FormData(event.currentTarget).get("token")).trim();
        setAccessToken(token);
        try { await api.get("/profile"); setLocked(false); }
        catch (err) {
            setAccessToken("");
            setError(getErrorMessage(err));
        } finally { setBusy(false); }
    }
    if (!locked) return children;
    return <main className="ambient-background grid min-h-dvh place-items-center p-4">
        <Card className="w-full max-w-sm space-y-4"><h1 className="text-2xl font-bold">Unlock GymTracker</h1>
        <p className="text-text-secondary">Enter your access token. Refreshing or reopening the app will lock it again.</p>
        <form className="space-y-3" onSubmit={unlock}>
            <Input autoFocus required name="token" type="password" autoComplete="current-password" label="Access token" error={error}/>
            <Button type="submit" loading={busy}>Unlock</Button>
        </form></Card>
    </main>;
}
