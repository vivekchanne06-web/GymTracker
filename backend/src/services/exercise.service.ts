import { Types, type QueryFilter } from "mongoose";
import Exercise from "../models/exercise.model.ts";
import CustomExercise from "../models/customExercise.model.ts";
import type { IExercise } from "../types/exercise.types.ts";
import { validateCustomExercise, type validateExerciseFilters } from "../validators/exercise.validator.ts";

type ExerciseFilters = ReturnType<typeof validateExerciseFilters>;
const customSlug = /^custom-[a-f0-9]{24}$/;

function listQuery(filters: ExerciseFilters): QueryFilter<IExercise> {
    const { search, muscleGroup, equipment, exerciseType, trackingType, category, movementPattern, difficulty } = filters;
    const filter: QueryFilter<IExercise> = {};
    if (search) {
        filter.$and = search.split(/[\s-]+/).filter(Boolean).map(word => {
            const match = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            return { $or: [{ name: match }, { aliases: match }, { equipment: match }, { slug: match }] };
        });
        if (!filter.$and.length) delete filter.$and;
    }
    if (muscleGroup) filter.$or = [{ primaryMuscles: muscleGroup }, { secondaryMuscles: muscleGroup }];
    for (const [key, value] of Object.entries({ equipment, exerciseType, trackingType, category, movementPattern, difficulty })) {
        if (value !== undefined) filter[key] = value;
    }
    return filter;
}

export async function getAllExercises(userId: string, filters: ExerciseFilters, privateOnly = false) {
    const { page, limit } = filters;
    const filter = listQuery(filters);
    const sharedFilter = { ...filter, isActive: { $ne: false } };
    const privateFilter = { ...filter, userId, isArchived: false };
    // Use identical binary ordering for both owner and shared prefixes.
    const prefix = page * limit;
    const order = { name: 1, slug: 1 } as const;
    const [shared, sharedCount, custom, customCount] = await Promise.all([
        privateOnly ? [] : Exercise.find(sharedFilter).sort(order).limit(prefix).lean(),
        privateOnly ? 0 : Exercise.countDocuments(sharedFilter),
        CustomExercise.find(privateFilter).select("-userId -normalizedName").sort(order).limit(prefix).lean(),
        CustomExercise.countDocuments(privateFilter)
    ]);
    const compare = (a: IExercise, b: IExercise) => Buffer.compare(Buffer.from(a.name), Buffer.from(b.name)) ||
        Buffer.compare(Buffer.from(a.slug), Buffer.from(b.slug));
    const data = [...shared, ...custom].sort(compare).slice((page - 1) * limit, prefix);
    const total = sharedCount + customCount;
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

// Custom slugs are globally distinct, immutable and only resolved for their owner.
export async function getExerciseBySlug(userId: string, slug: string, includeArchived = false) {
    slug = slug.trim().toLowerCase();
    if (customSlug.test(slug)) {
        return CustomExercise.findOne({ userId, slug, ...(includeArchived ? {} : { isArchived: false }) })
            .select("-userId -normalizedName").lean();
    }
    return Exercise.findOne({ slug, ...(includeArchived ? {} : { isActive: { $ne: false } }) }).lean();
}

export async function getExercisesBySlugs(userId: string, slugs: string[], includeArchived = false) {
    const sharedSlugs = slugs.filter(slug => !customSlug.test(slug));
    const privateSlugs = slugs.filter(slug => customSlug.test(slug));
    const [shared, custom] = await Promise.all([
        sharedSlugs.length ? Exercise.find({ slug: { $in: sharedSlugs }, ...(includeArchived ? {} : { isActive: { $ne: false } }) }).lean() : [],
        privateSlugs.length ? CustomExercise.find({ userId, slug: { $in: privateSlugs }, ...(includeArchived ? {} : { isArchived: false }) })
            .select("-userId -normalizedName").lean() : []
    ]);
    return [...shared, ...custom];
}

export async function getExerciseAlternatives(userId: string, slug: string) {
    const exercise = await getExerciseBySlug(userId, slug);
    if (!exercise) return null;
    return (await getExercisesBySlugs(userId, exercise.alternatives)).sort((a, b) => a.name.localeCompare(b.name));
}

async function validateAlternatives(userId: string, slug: string, alternatives: string[]) {
    if (alternatives.includes(slug) || (await getExercisesBySlugs(userId, alternatives)).length !== alternatives.length) {
        throw new Error("Invalid exercise alternatives");
    }
}

export async function createCustomExercise(userId: string, input: unknown) {
    const data = validateCustomExercise(input);
    const _id = new Types.ObjectId();
    const slug = `custom-${_id.toHexString()}`;
    await validateAlternatives(userId, slug, data.alternatives);
    await CustomExercise.create({ ...data, _id, slug, userId, normalizedName: data.name.toLowerCase() });
    return getExerciseBySlug(userId, slug);
}

export async function updateCustomExercise(userId: string, id: string, input: unknown) {
    if (!Types.ObjectId.isValid(id)) throw new Error("Invalid exercise id");
    const existing = await CustomExercise.findOne({ _id: id, userId, isArchived: false });
    if (!existing) throw new Error("Exercise not found");
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid exercise");
    const data = validateCustomExercise({ ...existing.toObject(), ...input });
    if (Object.hasOwn(input, "alternatives")) await validateAlternatives(userId, existing.slug, data.alternatives);
    const updated = await CustomExercise.findOneAndUpdate(
        { _id: id, userId, isArchived: false },
        { $set: { ...data, normalizedName: data.name.toLowerCase() } },
        { returnDocument: "after", runValidators: true }
    ).select("-userId -normalizedName").lean();
    if (!updated) throw new Error("Exercise not found");
    return updated;
}

export async function archiveCustomExercise(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new Error("Invalid exercise id");
    const result = await CustomExercise.updateOne(
        { _id: id, userId, isArchived: false }, { $set: { isArchived: true } }
    );
    if (!result.matchedCount) throw new Error("Exercise not found");
}
