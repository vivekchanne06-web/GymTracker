// Conservative product rejection bounds, not training prescriptions, clinical
// safety thresholds or a formula for generating recommended weights.
export const LOAD_PROGRESSION_POLICY = {
    minimumDistinctDays: 3,
    historyWindowDays: 30,
    maxDaysSinceLatest: 14,
    maxGapDays: 14,
    maxRelativeIncrease: 0.10,
    maxRpe: 8,
    minRir: 2,
    feedbackWindowDays: 14,
    highFatigue: 4, // Existing feedback scale 1–5.
    lowEnergy: 2,
} as const;
