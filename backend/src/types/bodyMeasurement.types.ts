import type { Types } from "mongoose";
export interface IBodyMeasurement {
    userId: Types.ObjectId;
    date: Date;
    updatedAt?: Date;
    weight?: number;
    waist?: number;
    neck?: number;
    hip?: number;
    chest?: number;
    shoulders?: number;
    arms?: number;
    thighs?: number;
    calves?: number;
    bodyFatPercentage?: number;
    notes?: string;
}
export const measurementFields = ["weight","waist","neck","hip","chest","shoulders","arms","thighs","calves","bodyFatPercentage"] as const;
