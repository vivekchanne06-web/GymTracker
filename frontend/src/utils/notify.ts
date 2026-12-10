export function notify(message: string) {
    window.dispatchEvent(new CustomEvent("gymtracker:notice",{detail:message}));
}
