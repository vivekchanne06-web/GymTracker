import { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface InstallEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<{outcome: "accepted" | "dismissed"}>;
}
export default function InstallApp() {
    const [event, setEvent] = useState<InstallEvent | null>(null);
    useEffect(() => {
        function ready(e: Event) { e.preventDefault(); setEvent(e as InstallEvent); }
        function installed() { setEvent(null); }
        window.addEventListener("beforeinstallprompt", ready);
        window.addEventListener("appinstalled", installed);
        return () => {
            window.removeEventListener("beforeinstallprompt", ready);
            window.removeEventListener("appinstalled", installed);
        };
    }, []);
    if (!event) return null;
    return <button className="sheet-close flex items-center gap-2" onClick={async () => {
        setEvent(null);
        await event.prompt();
    }}><Download size={17}/>Install GymTracker</button>;
}
