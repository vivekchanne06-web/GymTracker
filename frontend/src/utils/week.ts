export function weekOf(day: string) {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => new Date(+d + i * 86400000).toISOString().slice(0, 10));
}
