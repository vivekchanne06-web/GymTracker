export function weekOf(day: string) {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => new Date(+d + i * 86400000).toISOString().slice(0, 10));
}

type Day = { completed: number; partial: number; occurrence: string };

export function dayStatus(day?: Day, fallback?: string) {
    if (!day) return fallback;
    if (day.completed) return "Completed";
    if (day.partial) return "Partially Completed";
    switch (day.occurrence) {
        case "rest":
            return "Rest Day";
        case "rescheduled":
            return "Rescheduled";
        case "skipped":
            return "Skipped";
        case "missed":
            return "Automatically Skipped";
        case "paused":
            return "Paused";
        default:
            return fallback;
    }
}
