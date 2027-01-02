import { context, after, type Input, type Context } from "./analytics/query.ts";
import { isObjectIdOrHexString } from "mongoose";

import BodyMeasurement from "../models/bodyMeasurement.model.ts";

import type {
    IBodyMeasurement
} from "../types/bodyMeasurement.types.ts";


type BodyMeasurementInput = Omit<
    IBodyMeasurement,
    "date" | "userId"
> & {
    date?: Date | string;
};


// Validate authenticated user identity
const validateUserId = (userId: string) => {
    if (!isObjectIdOrHexString(userId)) {
        throw new Error("Invalid user identity");
    }
};


// Validate measurement identity
const validateMeasurementId = (measurementId: string) => {
    if (!isObjectIdOrHexString(measurementId)) {
        throw new Error("Invalid body measurement ID");
    }
};


// Record a new body measurement
export const addBodyMeasurement = async (
    userId: string,
    data: BodyMeasurementInput
) => {
    validateUserId(userId);

    const date = data.date
        ? new Date(data.date)
        : new Date();

    if (Number.isNaN(date.getTime())) {
        throw new Error("Invalid measurement date");
    }

    const measurement = await BodyMeasurement.create({
        ...data,
        date,
        userId
    });

    return measurement.toObject();
};


// Get the latest body measurement
export const getLatestBodyMeasurement = async (
    userId: string
) => {
    validateUserId(userId);

    return await BodyMeasurement.findOne({
        userId
    })
        .sort({ date: -1, _id: -1 })
        .lean();
};


export function measurementFilter(c:Context) {
    const {from,to}=c.dates;
    const localDate = { $dateToString:{format:"%Y-%m-%d",date:"$date",timezone:c.timezone} };
    return { userId:c.userId,
        ...(c.cutoff && {date:{$lte:c.cutoff},updatedAt:{$lte:c.cutoff},createdAt:{$lte:c.cutoff}}),
        ...(from && to && {$expr:{$and:[{$gte:[localDate,from]},{$lte:[localDate,to]}]}})
    };
}

export async function getBodyMeasurementHistory(userId:string,query:Input={}) {
    const c=await context(userId,query,"history");
    if(c.slug || c.programId || query.workingOnly) throw new Error("Invalid measurement filter");
    const {order,limit}=c.page;
    const entries=await BodyMeasurement.find({...measurementFilter(c),...after("date",c.page)})
        .sort({date:order,_id:order}).limit(limit+1).maxTimeMS(5000).lean();
    const more=entries.length>limit;
    if(more) entries.pop();
    const last=entries.at(-1);
    return {entries,nextCursor:more && last ? last.date.getTime()+"."+last._id : null};
}

// Get an individual body measurement
export const getBodyMeasurementById = async (
    userId: string,
    measurementId: string
) => {
    validateUserId(userId);
    validateMeasurementId(measurementId);

    const measurement = await BodyMeasurement.findOne({
        _id: measurementId,
        userId
    }).lean();

    if (!measurement) {
        throw new Error("Body measurement not found");
    }

    return measurement;
};


// Update an existing body measurement
export const updateBodyMeasurement = async (
    userId: string,
    measurementId: string,
    data: Partial<BodyMeasurementInput>
) => {
    validateUserId(userId);
    validateMeasurementId(measurementId);

    const measurement = await BodyMeasurement.findOne({
        _id: measurementId,
        userId
    });

    if (!measurement) {
        throw new Error("Body measurement not found");
    }

    const allowedFields = [
        "date",
        "weight",
        "waist",
        "neck",
        "hip",
        "chest",
        "shoulders",
        "arms",
        "thighs",
        "calves",
        "bodyFatPercentage",
        "notes"
    ] as const;

    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(data, field)) {
            measurement.set(field, data[field]);
        }
    }

    await measurement.save();

    return measurement.toObject();
};


// Delete an incorrect body measurement
export const deleteBodyMeasurement = async (
    userId: string,
    measurementId: string
) => {
    validateUserId(userId);
    validateMeasurementId(measurementId);

    const measurement = await BodyMeasurement.findOneAndDelete({
        _id: measurementId,
        userId
    });

    if (!measurement) {
        throw new Error("Body measurement not found");
    }

    return {
        message: "Body measurement deleted successfully"
    };
};