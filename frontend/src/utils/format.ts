let displayUnits = "native";
export function setUnits(unit: string) {
    displayUnits = unit;
}
// Format numeric values
export const formatNumber = (value: number | null | undefined, decimals = 2): string => {
    if (value == null) return "Unavailable";
    return new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: decimals,
    }).format(value);
};

// Format weight
export const formatWeight = (weight?: number | null): string => {
    return weight == null
        ? "N/A"
        : displayUnits === "imperial"
          ? `${formatNumber(weight / 0.45359237)} lb`
          : `${formatNumber(weight)} kg`;
};

// Format body measurements
export const formatMeasurement = (value?: number | null): string => {
    return value == null
        ? "N/A"
        : displayUnits === "metric"
          ? `${formatNumber(value * 2.54)} cm`
          : `${formatNumber(value)} in`;
};

// Format percentage
export const formatPercentage = (value?: number | null): string => {
    return value == null ? "N/A" : `${formatNumber(value)}%`;
};

// Format cardio distance
export const formatDistance = (distance?: number | null): string => {
    return distance == null ? "N/A" : `${formatNumber(distance)} km`;
};

// Format countdown: 01:30
export const formatTimer = (seconds: number): string => {
    const totalSeconds = Math.max(0, Math.ceil(seconds));

    const minutes = Math.floor(totalSeconds / 60);

    const remainingSeconds = totalSeconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
};

// Format duration: 1h 15m
export const formatDuration = (minutes: number): string => {
    const totalMinutes = Math.max(0, Math.round(minutes));

    const hours = Math.floor(totalMinutes / 60);

    const remainingMinutes = totalMinutes % 60;

    if (hours === 0) {
        return `${remainingMinutes}m`;
    }

    return `${hours}h ${remainingMinutes}m`;
};

// Format signed progress values
export const formatSignedNumber = (value: number): string => {
    return value > 0 ? `+${formatNumber(value)}` : formatNumber(value);
};
