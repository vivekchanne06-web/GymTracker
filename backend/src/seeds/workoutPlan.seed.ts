import {
    WorkoutSplit as S,
    CardioType as C,
    CardioIntensity as I,
    type IWorkoutPlan,
    type IWorkoutExercise,
    type IWorkoutExerciseOption,
    type ICardioRoutine
} from "../types/workoutPlan.types.ts";

import { TrackingType } from "../types/exercise.types.ts";
import { exerciseSeed } from "./exercise.seed.ts";

// ============================================================
// HELPERS
// ============================================================

// Repetition-based exercise
const reps = (
    exerciseSlug: string,
    minReps: number,
    maxReps: number,
    restSeconds: number = 90,
    perSide: boolean = false
): IWorkoutExerciseOption => ({
    exerciseSlug,
    minReps,
    maxReps,
    restSeconds,
    perSide
});

// Duration-based exercise
const duration = (
    exerciseSlug: string,
    minDuration: number,
    maxDuration: number,
    restSeconds: number = 60,
    perSide: boolean = false
): IWorkoutExerciseOption => ({
    exerciseSlug,
    minDuration,
    maxDuration,
    restSeconds,
    perSide
});

// Exercise slot
const slot = (
    name: string,
    sets: number,
    ...options: IWorkoutExerciseOption[]
): IWorkoutExercise => ({
    name,
    sets,
    options
});

// ============================================================
// OPTIONAL CARDIO
// ============================================================

const cardio = (
    intensity: I = I.MODERATE
): ICardioRoutine => ({
    options: [
        { type: C.TREADMILL, intensity },
        { type: C.WALKING, intensity },
        { type: C.JOGGING, intensity },
        { type: C.RUNNING, intensity },
        { type: C.CYCLING, intensity },
        { type: C.ELLIPTICAL, intensity },
        { type: C.JUMP_ROPE, intensity },
        { type: C.STAIR_CLIMBER, intensity }
    ]
});

// ============================================================
// DAY 1 - CHEST + SHOULDERS
// ============================================================

const chestShoulders: Omit<IWorkoutPlan, "userId"> = {
    name: "Chest + Shoulders",
    split: S.CHEST_SHOULDERS,
    day: 1,

    exercises: [

        // Flat chest press
        slot("Flat Chest Press", 3,
            reps("barbell-bench-press", 6, 10, 180),
            reps("dumbbell-bench-press", 8, 12, 120),
            reps("chest-press-machine", 8, 12, 120)
        ),

        // Upper chest
        slot("Upper Chest", 3,
            reps("incline-dumbbell-press", 8, 12, 120),
            reps("incline-barbell-press", 6, 10, 180),
            reps("incline-chest-press-machine", 8, 12, 120)
        ),

        // Additional chest and bodyweight strength
        slot("Chest Accessory", 2,
            reps("parallel-bar-dips", 6, 12, 120),
            reps("decline-bench-press", 8, 12, 120),
            reps("push-ups", 10, 20, 90)
        ),

        // Front delts
        slot("Shoulder Press", 2,
            reps("dumbbell-shoulder-press", 8, 12, 120),
            reps("barbell-overhead-press", 6, 10, 180),
            reps("machine-shoulder-press", 8, 12, 120),
            reps("pike-push-ups", 6, 12, 120)
        ),

        // Side delts
        slot("Side Delts", 3,
            reps("dumbbell-lateral-raise", 12, 20, 60),
            reps("cable-lateral-raise", 12, 20, 60, true),
            reps("machine-lateral-raise", 12, 20, 60)
        ),

        // Chest isolation
        slot("Chest Isolation", 2,
            reps("cable-chest-fly", 12, 15, 60),
            reps("pec-deck-fly", 12, 15, 60),
            reps("dumbbell-fly", 12, 15, 90)
        )
    ],

    cardio: cardio()
};

// ============================================================
// DAY 2 - BACK + REAR DELTS
// ============================================================

const back: Omit<IWorkoutPlan, "userId"> = {
    name: "Back + Rear Delts",
    split: S.BACK,
    day: 2,

    exercises: [

        // Posterior chain
        slot("Posterior Chain", 2,
            reps("back-extension", 12, 15, 90),
            reps("conventional-deadlift", 5, 8, 180),
            reps("bird-dog", 10, 12, 60, true)
        ),

        // Back width
        slot("Vertical Pull", 3,
            reps("pull-ups", 5, 10, 120),
            reps("chin-ups", 5, 10, 120),
            reps("lat-pulldown", 8, 12, 120),
            reps("neutral-grip-pulldown", 8, 12, 120)
        ),

        // Back thickness
        slot("Horizontal Pull", 3,
            reps("mid-row-machine", 8, 12, 120),
            reps("seated-cable-row", 8, 12, 120),
            reps("single-arm-dumbbell-row", 10, 12, 90, true),
            reps("barbell-row", 6, 10, 180),
            reps("chest-supported-dumbbell-row", 8, 12, 120)
        ),

        // Upper traps
        slot("Upper Traps", 2,
            reps("dumbbell-shrugs", 10, 15, 90),
            reps("barbell-shrugs", 10, 15, 90),
            reps("cable-shrugs", 12, 15, 60)
        ),

        // Rear shoulders
        slot("Rear Delts", 3,
            reps("reverse-pec-deck", 12, 15, 60),
            reps("cable-rear-delt-fly", 12, 20, 60),
            reps("dumbbell-rear-delt-fly", 12, 20, 60),
            reps("face-pull", 12, 20, 60)
        ),

        // Functional grip strength
        slot("Grip Strength", 2,
            duration("dead-hang", 20, 45, 60),
            duration("farmers-walk", 30, 45, 90),
            duration("plate-pinch-hold", 20, 40, 60)
        )
    ],

    cardio: cardio()
};

// ============================================================
// DAY 3 - LEGS + ABS
// ============================================================

const legsAbs: Omit<IWorkoutPlan, "userId"> = {
    name: "Legs + Abs",
    split: S.LEGS_ABS,
    day: 3,

    exercises: [

        // Quads and glutes
        slot("Main Leg Compound", 3,
            reps("barbell-squat", 6, 10, 180),
            reps("leg-press", 8, 12, 120),
            reps("hack-squat", 8, 12, 120),
            reps("goblet-squat", 10, 15, 120)
        ),

        // Hamstrings and glutes
        slot("Posterior Chain", 3,
            reps("romanian-deadlift", 8, 10, 180),
            reps("dumbbell-romanian-deadlift", 8, 12, 120),
            reps("barbell-hip-thrust", 8, 12, 120),
            reps("machine-hip-thrust", 10, 12, 120),
            reps("glute-bridge", 12, 20, 90)
        ),

        // Additional quad training
        slot("Quad Accessory", 2,
            reps("bulgarian-split-squat", 8, 12, 120, true),
            reps("walking-lunges", 10, 12, 120, true),
            reps("reverse-lunges", 10, 12, 120, true),
            reps("leg-extension", 12, 15, 60),
            reps("assisted-pistol-squat", 6, 10, 90, true)
        ),

        // Hamstring isolation
        slot("Hamstring Curl", 3,
            reps("seated-leg-curl", 10, 15, 90),
            reps("lying-leg-curl", 10, 15, 90),
            reps("standing-leg-curl", 10, 15, 60, true)
        ),

        // Calves
        slot("Calves", 3,
            reps("standing-calf-raise", 12, 20, 60),
            reps("seated-calf-raise", 15, 20, 60),
            reps("dumbbell-calf-raise", 12, 20, 60),
            reps("leg-press-calf-raise", 12, 20, 60)
        ),

        // Abdominal training
        slot("Abdominal Strength", 3,
            reps("abdominal-crunch-machine", 10, 15, 60),
            reps("cable-crunch", 12, 15, 60),
            reps("floor-crunch", 15, 20, 60),
            reps("hanging-leg-raise", 8, 15, 90),
            reps("hanging-knee-raise", 10, 15, 60),
            reps("reverse-crunch", 12, 20, 60)
        ),

        // Core stability
        slot("Core Stability", 2,
            duration("plank", 30, 60, 60),
            duration("side-plank", 20, 40, 60, true),
            reps("pallof-press", 10, 15, 60, true),
            duration("tuck-l-sit", 10, 30, 60),
            duration("hollow-body-hold", 20, 40, 60)
        )
    ],

    cardio: cardio(I.LOW)
};

// ============================================================
// DAY 4 - BICEPS + TRICEPS + FOREARMS
// ============================================================

const arms: Omit<IWorkoutPlan, "userId"> = {
    name: "Biceps + Triceps + Forearms",
    split: S.ARMS,
    day: 4,

    exercises: [

        // Supported bicep curls
        slot("Preacher Curl", 3,
            reps("preacher-curl-machine", 8, 12, 90),
            reps("ez-bar-preacher-curl", 8, 12, 90),
            reps("dumbbell-preacher-curl", 10, 12, 60, true),
            reps("concentration-curl", 10, 12, 60, true)
        ),

        // General biceps development
        slot("Biceps Curl", 2,
            reps("straight-bar-curl", 8, 12, 90),
            reps("ez-bar-curl", 8, 12, 90),
            reps("dumbbell-curl", 10, 12, 90, true),
            reps("cable-curl", 10, 15, 60),
            reps("incline-dumbbell-curl", 10, 12, 90, true)
        ),

        // Brachialis and forearms
        slot("Hammer Curl", 2,
            reps("dumbbell-hammer-curl", 10, 15, 60, true),
            reps("rope-hammer-curl", 10, 15, 60),
            reps("reverse-ez-bar-curl", 10, 15, 60)
        ),

        // Triceps long head
        slot("Triceps Extension", 2,
            reps("overhead-cable-extension", 10, 15, 90),
            reps("overhead-dumbbell-extension", 10, 12, 90),
            reps("skull-crusher", 10, 12, 90)
        ),

        // General triceps
        slot("Triceps Accessory", 2,
            reps("rope-pushdown", 10, 15, 60),
            reps("straight-bar-pushdown", 10, 15, 60),
            reps("v-bar-pushdown", 10, 15, 60),
            reps("close-grip-bench-press", 6, 10, 120),
            reps("diamond-push-ups", 8, 15, 90)
        ),

        // Wrist flexors
        slot("Forearm Flexors", 2,
            reps("dumbbell-wrist-curl", 12, 20, 60, true),
            reps("barbell-wrist-curl", 12, 20, 60)
        ),

        // Wrist extensors
        slot("Forearm Extensors", 2,
            reps("reverse-dumbbell-wrist-curl", 12, 20, 60, true),
            reps("reverse-barbell-wrist-curl", 12, 20, 60)
        )
    ],

    cardio: cardio()
};

// ============================================================
// COMBINE WORKOUT PLANS
// ============================================================

export const workoutPlanSeed: Omit<IWorkoutPlan, "userId">[] = [
    chestShoulders,
    back,
    legsAbs,
    arms
];

// ============================================================
// VALIDATION
// ============================================================

const exerciseMap = new Map(
    exerciseSeed.map(exercise => [
        exercise.slug,
        exercise
    ])
);

const validateWorkoutPlans = (): void => {

    const days = new Set<number>();
    const splits = new Set<string>();

    for (const plan of workoutPlanSeed) {

        if (
            !Number.isInteger(plan.day) ||
            plan.day < 1 ||
            plan.day > 4
        ) {
            throw new Error(`Invalid workout day: ${plan.day}`);
        }

        if (days.has(plan.day)) {
            throw new Error(`Duplicate workout day: ${plan.day}`);
        }

        if (splits.has(plan.split)) {
            throw new Error(`Duplicate workout split: ${plan.split}`);
        }

        days.add(plan.day);
        splits.add(plan.split);

        const slotNames = new Set<string>();

        for (const exerciseSlot of plan.exercises) {

            if (slotNames.has(exerciseSlot.name)) {
                throw new Error(
                    `Duplicate slot: ${exerciseSlot.name}`
                );
            }

            slotNames.add(exerciseSlot.name);

            if (
                !Number.isInteger(exerciseSlot.sets) ||
                exerciseSlot.sets < 1 ||
                exerciseSlot.options.length === 0
            ) {
                throw new Error(
                    `Invalid exercise slot: ${exerciseSlot.name}`
                );
            }

            const optionSlugs = new Set<string>();

            for (const option of exerciseSlot.options) {

                const exercise = exerciseMap.get(
                    option.exerciseSlug
                );

                if (!exercise) {
                    throw new Error(
                        `Unknown exercise: ${option.exerciseSlug}`
                    );
                }

                if (optionSlugs.has(option.exerciseSlug)) {
                    throw new Error(
                        `Duplicate option: ${option.exerciseSlug}`
                    );
                }

                optionSlugs.add(option.exerciseSlug);

                const isDurationBased =
                    exercise.trackingType === TrackingType.DURATION ||
                    exercise.trackingType === TrackingType.WEIGHT_DURATION;

                const min = isDurationBased
                    ? option.minDuration
                    : option.minReps;

                const max = isDurationBased
                    ? option.maxDuration
                    : option.maxReps;

                const hasUnexpectedTargets = isDurationBased
                    ? option.minReps !== undefined ||
                      option.maxReps !== undefined
                    : option.minDuration !== undefined ||
                      option.maxDuration !== undefined;

                if (
                    min === undefined ||
                    max === undefined ||
                    !Number.isInteger(min) ||
                    !Number.isInteger(max) ||
                    min < 1 ||
                    max < min ||
                    hasUnexpectedTargets
                ) {
                    throw new Error(
                        `Invalid training target: ${option.exerciseSlug}`
                    );
                }

                if (
                    !Number.isInteger(option.restSeconds) ||
                    option.restSeconds < 0
                ) {
                    throw new Error(
                        `Invalid rest time: ${option.exerciseSlug}`
                    );
                }
            }
        }
    }

    if (days.size !== 4) {
        throw new Error("Exactly four workout days are required");
    }
};

validateWorkoutPlans();