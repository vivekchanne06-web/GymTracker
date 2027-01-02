let TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(key: string, locale: string, options: Intl.DateTimeFormatOptions) {
    const id = key + "-" + options.timeZone;
    let value = formatters.get(id);
    if (!value) {
        value = new Intl.DateTimeFormat(locale, options);
        formatters.set(id, value);
    }
    return value;
}
export function setTimezone(zone: string) {
    if (zone !== TIMEZONE) formatters.clear();
    TIMEZONE = zone;
}

// Format date: 10 Dec 2026
export const formatDate = (date: string): string => {
    return formatter("date", "en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: date.length === 10 ? "UTC" : TIMEZONE,
    }).format(new Date(date));
};

// Format time: 07:30 am
export const formatTime = (date: string): string => {
    return formatter("time", "en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: date.length === 10 ? "UTC" : TIMEZONE,
    }).format(new Date(date));
};

// Format complete date and time
export const formatDateTime = (date: string): string => {
    return `${formatDate(date)}, ${formatTime(date)}`;
};

// Get date in YYYY-MM-DD format using account timezone
export const getIndiaDate = (date: Date = new Date()): string => {
    const parts = formatter("day", "en-CA", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);

    const year = parts.find((part) => part.type === "year")?.value;

    const month = parts.find((part) => part.type === "month")?.value;

    const day = parts.find((part) => part.type === "day")?.value;

    return `${year}-${month}-${day}`;
};

// Get weekday: Monday, Tuesday...
export const getWeekday = (date: string): string => {
    return formatter("weekday", "en-IN", {
        weekday: "long",
        timeZone: date.length === 10 ? "UTC" : TIMEZONE,
    }).format(new Date(date));
};

export function testerBirthLimit() {
    if (import.meta.env.VITE_TESTER_BUILD !== "true") return undefined;
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
    const date = String(Number(today.slice(0, 4)) - 18) + today.slice(4);
    return new Date(date).toISOString().startsWith(date) ? date : date.slice(0, 8) + "28";
}
