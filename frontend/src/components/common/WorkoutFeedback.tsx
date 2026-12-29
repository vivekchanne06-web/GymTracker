import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Sheet from "../ui/Sheet";
import Button from "../ui/Button";
import { confirmEvent, type Confirmation } from "../../utils/confirm";

export default function WorkoutFeedback() {
    const [pending, setPending] = useState<Confirmation | null>(null);
    const [notice, setNotice] = useState("");
    const requestRef = useRef<Confirmation | null>(null);
    const location = useLocation();
    useEffect(() => {
        let timeout: number;
        const show = (event: Event) => {
            window.clearTimeout(timeout);
            setNotice((event as CustomEvent<string>).detail);
            timeout = window.setTimeout(() => setNotice(""), 3000);
        };
        window.addEventListener("gymtracker:notice", show);
        const request = (e: Event) => {
            requestRef.current?.resolve(false);
            requestRef.current = (e as CustomEvent<Confirmation>).detail;
            setPending(requestRef.current);
        };
        window.addEventListener(confirmEvent, request);
        return () => {
            window.clearTimeout(timeout);
            window.removeEventListener("gymtracker:notice", show);
            window.removeEventListener(confirmEvent, request);
        };
    }, []);
    useEffect(() => {
        window.scrollTo(0, 0);
        return () => {
            requestRef.current?.resolve(false);
            requestRef.current = null;
            setPending(null);
        };
    }, [location.pathname]);
    const answer = (accepted: boolean) => { pending?.resolve(accepted); requestRef.current = null; setPending(null); };
    return <>
        <div className={notice ? "journal-toast" : "sr-only"} role="status">{notice}</div>
        {pending && <Sheet title={pending.title} onClose={() => answer(false)}>
            <div className="flex flex-wrap gap-3">
                <Button variant="secondary" autoFocus onClick={() => answer(false)}>Go back</Button>
                <Button onClick={() => answer(true)}>Confirm</Button>
            </div>
        </Sheet>}
    </>;
}
