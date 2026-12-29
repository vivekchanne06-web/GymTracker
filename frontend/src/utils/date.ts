let TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
export function setTimezone(zone: string) {
    TIMEZONE = zone;
}

// Format date: 10 Dec 2026
export const formatDate = (date: string): string => {
    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: date.length === 10 ? "UTC" : TIMEZONE,
    }).format(new Date(date));
};

// Format time: 07:30 am
export const formatTime = (date: string): string => {
    return new Intl.DateTimeFormat("en-IN", {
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
    const parts = new Intl.DateTimeFormat("en-CA", {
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
    return new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        timeZone: date.length === 10 ? "UTC" : TIMEZONE,
    }).format(new Date(date));
};
