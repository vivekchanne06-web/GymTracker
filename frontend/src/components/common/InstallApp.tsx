import { useSyncExternalStore } from "react";
import { notify } from "../../utils/notify";
import { Download } from "lucide-react";

interface InstallEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<{outcome: "accepted" | "dismissed"}>;
}
// The browser can offer installation while the access gate is still visible.
let pending: InstallEvent | null = null;
const changes = new EventTarget();
function update(event: InstallEvent | null) {
    pending = event;
    changes.dispatchEvent(new Event("change"));
}
window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    update(event as InstallEvent);
});
window.addEventListener("appinstalled", () => update(null));
function subscribe(listener: () => void) {
    changes.addEventListener("change", listener);
    return () => changes.removeEventListener("change", listener);
}

export default function InstallApp() {
    const event = useSyncExternalStore(subscribe, () => pending);
    if (!event) return null;
    return <button type="button" className="install-app flex items-center gap-2" onClick={async () => {
        update(null);
        try { await event.prompt(); }
        catch { notify("Open the browser menu to install GymTracker."); }
    }}><Download size={17}/>Install GymTracker</button>;
}
