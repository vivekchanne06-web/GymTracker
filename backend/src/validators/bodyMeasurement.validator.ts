import type {
    IBodyMeasurement
} from "../types/bodyMeasurement.types.ts";

type BodyMeasurementInput = Omit<IBodyMeasurement, "date"> & {
    date?: string;
};


// Validate incoming body measurement data
export const validateBodyMeasurement = (
    body: unknown,
    isUpdate: boolean = false
): Partial<BodyMeasurementInput> => {

    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid measurement data");
    }

    const data = body as Record<string, unknown>;

    const result: Partial<BodyMeasurementInput> = {};

    // Numeric measurement fields
    const numericFields = [
        "weight",
        "waist",
        "neck",
        "hip",
        "chest",
        "shoulders",
        "arms",
        "thighs",
        "calves",
        "bodyFatPercentage"
    ] as const;

    // Weight is compulsory when creating a record
    if (!isUpdate && data.weight === undefined) {
        throw new Error("Weight is required");
    }

    // Validate numeric measurements
    for (const field of numericFields) {

        const value = data[field];

        if (value === undefined) {
            continue;
        }

        if (typeof value !== "number" || !Number.isFinite(value)) {
            throw new Error(`Invalid ${field}`);
        }

        if (field === "bodyFatPercentage") {

            if (value < 0 || value > 100) {
                throw new Error("Invalid body fat percentage");
            }

        } else if (value <= 0) {
            throw new Error(`Invalid ${field}`);
        }

        result[field] = value;
    }

    // Validate measurement date
    if (data.date !== undefined) {

        if (
            typeof data.date !== "string" ||
            Number.isNaN(new Date(data.date).getTime())
        ) {
            throw new Error("Invalid measurement date");
        }

        result.date = data.date;
    }

    // Validate optional notes
    if (data.notes !== undefined) {

        if (typeof data.notes !== "string") {
            throw new Error("Invalid measurement notes");
        }

        result.notes = data.notes.trim();
    }

    // Prevent empty updates
    if (isUpdate && Object.keys(result).length === 0) {
        throw new Error("Invalid empty measurement update");
    }

    return result;
};