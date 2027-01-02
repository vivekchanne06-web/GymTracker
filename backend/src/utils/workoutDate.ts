export function getLocalDate(
    timezone: string,
    date = new Date()
): string {
    return new Intl.DateTimeFormat("sv-SE", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(date);
}

export function isLocalDate(value: unknown): value is string {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

export function addLocalDays(
    date: string,
    days: number
): string {
    const result = new Date(`${date}T00:00:00.000Z`);

    result.setUTCDate(result.getUTCDate() + days);

    return result.toISOString().slice(0, 10);
}

export function getLocalWeekday(date: string): number {
    return new Date(`${date}T00:00:00.000Z`).getUTCDay();
}

export function getWeekBounds(date: string) {
    const weekday = getLocalWeekday(date);

    const daysSinceMonday = (weekday + 6) % 7;

    const start = addLocalDays(date, -daysSinceMonday);

    return {
        start,
        endExclusive: addLocalDays(start, 7)
    };
}