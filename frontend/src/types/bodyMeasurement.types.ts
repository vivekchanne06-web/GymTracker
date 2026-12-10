// ==================== BODY MEASUREMENT ====================

export interface IBodyMeasurement {
    _id: string;

    date: string;

    weight: number;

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

    createdAt: string;
    updatedAt: string;
}


// ==================== CREATE MEASUREMENT ====================

export type CreateBodyMeasurementInput = Omit<
    IBodyMeasurement,
    "_id" | "createdAt" | "updatedAt" | "date"
> & {
    date?: string;
};


// ==================== UPDATE MEASUREMENT ====================

export type UpdateBodyMeasurementInput =
    Partial<CreateBodyMeasurementInput>;