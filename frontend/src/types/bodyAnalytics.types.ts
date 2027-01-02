import type { IBodyMeasurement } from "./bodyMeasurement.types";

// ==================== BODY COMPOSITION TARGETS ====================

export interface IBodyCompositionTargets {
    targetWeight: number | null;
    targetWaist: number | null;

    weightDifference: number | null;
    waistDifference: number | null;
}

// ==================== BODY COMPOSITION ====================

export interface IBodyComposition {
    date: string;

    height: number;
    weight: number;
    waist?: number;

    bmi: number;

    bodyFatPercentage: number | null;
    fatMass: number | null;
    leanBodyMass: number | null;

    waistToHeightRatio: number | null;

    targets: IBodyCompositionTargets;
}

// ==================== WEIGHT PROGRESS ====================

export interface IWeightProgress {
    starting: number;
    current: number;

    lowest: number;
    highest: number;

    lost: number;
    lossPercentage: number;

    averageWeeklyLoss: number | null;

    target: number | null;
    remaining: number | null;
}

// ==================== WAIST PROGRESS ====================

export interface IWaistProgress {
    starting: number | null;
    current: number | null;

    lost: number | null;

    target: number | null;
    remaining: number | null;
}

// ==================== MEASUREMENT HISTORY ====================

export type IBodyMeasurementHistory = Omit<IBodyMeasurement, "_id" | "createdAt" | "updatedAt" | "notes">;

// ==================== BODY MEASUREMENT PROGRESS ====================

export interface IBodyMeasurementProgress {
    metrics: Record<string, { displayValue: number | null; displayUnit: string }>;
    trackingStartedAt: string;
    latestMeasurementAt: string;

    trackingDays: number;
    totalMeasurements: number;

    weight: IWeightProgress;
    waist: IWaistProgress;

    history: IBodyMeasurementHistory[];
}
