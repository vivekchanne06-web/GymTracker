import {
    MuscleGroup, Equipment, ExerciseType, TrackingType,
    ExerciseCategory, MovementPattern, Difficulty, type IExercise
} from "../types/exercise.types.ts";

const validateEnum = <T extends string>(value: unknown, allowed: readonly T[], field: string): T | undefined => {
    if (value === undefined) return undefined;
    const match = allowed.find(item => item === value);
    if (match === undefined) throw new Error(`Invalid ${field}`);
    return match;
};

function positiveInt(value: unknown, fallback: number, max: number, field: string) {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error(`Invalid ${field}`);
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 1 || number > max) throw new Error(`Invalid ${field}`);
    return number;
}

export const validateExerciseFilters = (query: Record<string, unknown>) => {
    const { search } = query;
    if (search !== undefined && (typeof search !== "string" || search.length > 120)) {
        throw new Error("Invalid search query");
    }
    return {
        search: search?.trim(),
        muscleGroup: validateEnum(query.muscleGroup, Object.values(MuscleGroup), "muscle group"),
        equipment: validateEnum(query.equipment, Object.values(Equipment), "equipment"),
        exerciseType: validateEnum(query.exerciseType, Object.values(ExerciseType), "exercise type"),
        trackingType: validateEnum(query.trackingType, Object.values(TrackingType), "tracking type"),
        category: validateEnum(query.category, Object.values(ExerciseCategory), "category"),
        movementPattern: validateEnum(query.movementPattern, Object.values(MovementPattern), "movement pattern"),
        difficulty: validateEnum(query.difficulty, Object.values(Difficulty), "difficulty"),
        page: positiveInt(query.page, 1, 100, "page"),
        limit: positiveInt(query.limit, 200, 200, "limit")
    };
};

function requiredEnum<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
    const result = validateEnum(value, allowed, field);
    if (!result) throw new Error(`${field} is required`);
    return result;
}

function strings(value: unknown, field: string, maxItems: number, maxLength: number): string[] {
    if (!Array.isArray(value) || value.length > maxItems ||
        value.some(item => typeof item !== "string" || !item.trim() || item.trim().length > maxLength)) {
        throw new Error(`Invalid ${field}`);
    }
    return [...new Set(value.map(item => item.trim()))];
}

function muscles(value: unknown, field: string): MuscleGroup[] {
    return strings(value, field, Object.values(MuscleGroup).length, 50)
        .map(item => requiredEnum(item, Object.values(MuscleGroup), field));
}

export type CustomExerciseInput = Required<Omit<IExercise, "slug" | "isActive" | "aliases">>;

export function validateCustomExercise(value: unknown): CustomExerciseInput {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid exercise");
    const input = value as Record<string, unknown>;
    if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 120) throw new Error("Invalid name");
    const primaryMuscles = muscles(input.primaryMuscles, "primary muscles");
    if (!primaryMuscles.length) throw new Error("Primary muscles are required");
    const secondaryMuscles = muscles(input.secondaryMuscles ?? [], "secondary muscles");
    if (secondaryMuscles.some(muscle => primaryMuscles.includes(muscle))) throw new Error("Invalid duplicate muscle groups");
    const instructions = strings(input.instructions, "instructions", 12, 500);
    if (!instructions.length) throw new Error("Instructions are required");
    if (input.perSide !== undefined && typeof input.perSide !== "boolean") throw new Error("Invalid perSide");
    const alternatives = strings(input.alternatives ?? [], "alternatives", 20, 120).map(slug => slug.toLowerCase());
    if (alternatives.some(slug => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) throw new Error("Invalid alternative slug");
    const exerciseType = requiredEnum(input.exerciseType, Object.values(ExerciseType), "exercise type");
    const category = requiredEnum(input.category, Object.values(ExerciseCategory), "category");
    const expected = exerciseType === ExerciseType.CARDIO ? ExerciseCategory.CARDIO :
        exerciseType === ExerciseType.MOBILITY ? ExerciseCategory.MOBILITY :
        exerciseType === ExerciseType.CALISTHENICS ? ExerciseCategory.CALISTHENICS : ExerciseCategory.STRENGTH;
    if (category !== expected) throw new Error("Invalid exercise category for exercise type");
    return {
        name: input.name.trim(), primaryMuscles, secondaryMuscles, instructions, exerciseType, category,
        equipment: requiredEnum(input.equipment, Object.values(Equipment), "equipment"),
        trackingType: requiredEnum(input.trackingType, Object.values(TrackingType), "tracking type"),
        movementPattern: requiredEnum(input.movementPattern, Object.values(MovementPattern), "movement pattern"),
        difficulty: requiredEnum(input.difficulty, Object.values(Difficulty), "difficulty"),
        perSide: input.perSide === true, alternatives: [...new Set(alternatives)]
    };
}
