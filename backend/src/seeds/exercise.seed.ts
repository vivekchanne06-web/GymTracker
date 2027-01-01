import { expandLibrary } from "./library.seed.ts";
import {
    MuscleGroup as M,
    Equipment as E,
    ExerciseType as T,
    TrackingType as R,
    type IExercise
} from "../types/exercise.types.ts";

import { exerciseMetadata } from "./exerciseMetadata.seed.ts";

// ============================================================
// Helpers
// ============================================================

type Slug = string;
type ExerciseDefinition = Omit<IExercise, "alternatives">;

// Slugs are permanent identifiers.
// Do not change them when renaming exercises.

const exercise = (
    name: string,
    slug: Slug,
    primaryMuscles: M[],
    secondaryMuscles: M[],
    equipment: E,
    exerciseType: T,
    trackingType: R = R.WEIGHT_REPS
): ExerciseDefinition => ({
    name,
    slug,
    primaryMuscles,
    secondaryMuscles,
    equipment,
    exerciseType,
    trackingType
});

// ============================================================
// CHEST
// ============================================================

const chest: ExerciseDefinition[] = [
    // Flat press
    exercise("Barbell Bench Press", "barbell-bench-press",
        [M.CHEST], [M.SHOULDERS, M.TRICEPS], E.BARBELL, T.COMPOUND),

    exercise("Dumbbell Bench Press", "dumbbell-bench-press",
        [M.CHEST], [M.SHOULDERS, M.TRICEPS], E.DUMBBELL, T.COMPOUND),

    exercise("Chest Press Machine", "chest-press-machine",
        [M.CHEST], [M.TRICEPS, M.SHOULDERS], E.MACHINE, T.COMPOUND),

    exercise("Decline Bench Press", "decline-bench-press",
        [M.CHEST], [M.TRICEPS, M.SHOULDERS], E.BARBELL, T.COMPOUND),

    // Upper chest
    exercise("Incline Dumbbell Press", "incline-dumbbell-press",
        [M.CHEST], [M.SHOULDERS, M.TRICEPS], E.DUMBBELL, T.COMPOUND),

    exercise("Incline Barbell Press", "incline-barbell-press",
        [M.CHEST], [M.SHOULDERS, M.TRICEPS], E.BARBELL, T.COMPOUND),

    exercise("Incline Chest Press Machine", "incline-chest-press-machine",
        [M.CHEST], [M.SHOULDERS, M.TRICEPS], E.MACHINE, T.COMPOUND),

    // Isolation
    exercise("Cable Chest Fly", "cable-chest-fly",
        [M.CHEST], [M.SHOULDERS], E.CABLE, T.ISOLATION),

    exercise("Pec Deck Fly", "pec-deck-fly",
        [M.CHEST], [], E.MACHINE, T.ISOLATION),

    exercise("Dumbbell Fly", "dumbbell-fly",
        [M.CHEST], [M.SHOULDERS], E.DUMBBELL, T.ISOLATION),

    // Calisthenics
    exercise("Parallel Bar Dips", "parallel-bar-dips",
        [M.CHEST, M.TRICEPS], [M.SHOULDERS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS),

    exercise("Push Ups", "push-ups",
        [M.CHEST], [M.TRICEPS, M.SHOULDERS, M.ABS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS)
];

// ============================================================
// SHOULDERS
// ============================================================

const shoulders: ExerciseDefinition[] = [
    // Front delts and shoulder press
    exercise("Dumbbell Shoulder Press", "dumbbell-shoulder-press",
        [M.SHOULDERS], [M.TRICEPS], E.DUMBBELL, T.COMPOUND),

    exercise("Barbell Overhead Press", "barbell-overhead-press",
        [M.SHOULDERS], [M.TRICEPS], E.BARBELL, T.COMPOUND),

    exercise("Machine Shoulder Press", "machine-shoulder-press",
        [M.SHOULDERS], [M.TRICEPS], E.MACHINE, T.COMPOUND),

    // Side delts
    exercise("Dumbbell Lateral Raise", "dumbbell-lateral-raise",
        [M.SHOULDERS], [], E.DUMBBELL, T.ISOLATION),

    exercise("Cable Lateral Raise", "cable-lateral-raise",
        [M.SHOULDERS], [], E.CABLE, T.ISOLATION),

    exercise("Machine Lateral Raise", "machine-lateral-raise",
        [M.SHOULDERS], [], E.MACHINE, T.ISOLATION),

    // Rear delts
    exercise("Reverse Pec Deck", "reverse-pec-deck",
        [M.SHOULDERS], [M.BACK], E.MACHINE, T.ISOLATION),

    exercise("Cable Rear Delt Fly", "cable-rear-delt-fly",
        [M.SHOULDERS], [M.BACK], E.CABLE, T.ISOLATION),

    exercise("Dumbbell Rear Delt Fly", "dumbbell-rear-delt-fly",
        [M.SHOULDERS], [M.BACK], E.DUMBBELL, T.ISOLATION),

    exercise("Face Pull", "face-pull",
        [M.SHOULDERS], [M.BACK], E.CABLE, T.COMPOUND),

    // Calisthenics
    exercise("Wall Handstand", "wall-handstand",
        [M.SHOULDERS], [M.TRICEPS, M.ABS],
        E.BODYWEIGHT, T.CALISTHENICS, R.DURATION),

    exercise("Pike Push Ups", "pike-push-ups",
        [M.SHOULDERS], [M.TRICEPS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS)
];

// ============================================================
// BACK
// ============================================================

const back: ExerciseDefinition[] = [
    // Vertical pull
    exercise("Pull Ups", "pull-ups",
        [M.BACK], [M.BICEPS, M.FOREARMS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS),

    exercise("Chin Ups", "chin-ups",
        [M.BACK], [M.BICEPS, M.FOREARMS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS),

    exercise("Lat Pulldown", "lat-pulldown",
        [M.BACK], [M.BICEPS, M.FOREARMS], E.CABLE, T.COMPOUND),

    exercise("Neutral Grip Pulldown", "neutral-grip-pulldown",
        [M.BACK], [M.BICEPS, M.FOREARMS], E.CABLE, T.COMPOUND),

    // Horizontal pull
    exercise("Mid Row Machine", "mid-row-machine",
        [M.BACK], [M.BICEPS, M.SHOULDERS], E.MACHINE, T.COMPOUND),

    exercise("Seated Cable Row", "seated-cable-row",
        [M.BACK], [M.BICEPS, M.SHOULDERS], E.CABLE, T.COMPOUND),

    exercise("Single Arm Dumbbell Row", "single-arm-dumbbell-row",
        [M.BACK], [M.BICEPS, M.FOREARMS], E.DUMBBELL, T.COMPOUND),

    exercise("Barbell Row", "barbell-row",
        [M.BACK], [M.BICEPS, M.FOREARMS], E.BARBELL, T.COMPOUND),

    exercise("Chest Supported Dumbbell Row", "chest-supported-dumbbell-row",
        [M.BACK], [M.BICEPS, M.SHOULDERS], E.DUMBBELL, T.COMPOUND),

    // Upper traps
    exercise("Dumbbell Shrugs", "dumbbell-shrugs",
        [M.BACK], [M.FOREARMS], E.DUMBBELL, T.ISOLATION),

    exercise("Barbell Shrugs", "barbell-shrugs",
        [M.BACK], [M.FOREARMS], E.BARBELL, T.ISOLATION),

    exercise("Cable Shrugs", "cable-shrugs",
        [M.BACK], [M.FOREARMS], E.CABLE, T.ISOLATION),

    // Posterior chain
    exercise("Conventional Deadlift", "conventional-deadlift",
        [M.GLUTES, M.HAMSTRINGS, M.BACK],
        [M.QUADS, M.FOREARMS, M.ABS],
        E.BARBELL, T.COMPOUND),

    exercise("Back Extension", "back-extension",
        [M.BACK], [M.GLUTES, M.HAMSTRINGS],
        E.BODYWEIGHT, T.COMPOUND, R.REPS),

    exercise("Bird Dog", "bird-dog",
        [M.ABS, M.BACK], [M.GLUTES],
        E.BODYWEIGHT, T.COMPOUND, R.REPS),

    // Calisthenics
    exercise("Scapular Pull Ups", "scapular-pull-ups",
        [M.BACK], [M.SHOULDERS, M.FOREARMS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS)
];

// ============================================================
// BICEPS
// ============================================================

const biceps: ExerciseDefinition[] = [
    // Standing curls
    exercise("Straight Bar Curl", "straight-bar-curl",
        [M.BICEPS], [M.FOREARMS], E.BARBELL, T.ISOLATION),

    exercise("EZ Bar Curl", "ez-bar-curl",
        [M.BICEPS], [M.FOREARMS], E.EZ_BAR, T.ISOLATION),

    exercise("Dumbbell Curl", "dumbbell-curl",
        [M.BICEPS], [M.FOREARMS], E.DUMBBELL, T.ISOLATION),

    exercise("Cable Curl", "cable-curl",
        [M.BICEPS], [M.FOREARMS], E.CABLE, T.ISOLATION),

    // Preacher curls
    exercise("Preacher Curl Machine", "preacher-curl-machine",
        [M.BICEPS], [M.FOREARMS], E.MACHINE, T.ISOLATION),

    exercise("EZ Bar Preacher Curl", "ez-bar-preacher-curl",
        [M.BICEPS], [M.FOREARMS], E.EZ_BAR, T.ISOLATION),

    exercise("Dumbbell Preacher Curl", "dumbbell-preacher-curl",
        [M.BICEPS], [M.FOREARMS], E.DUMBBELL, T.ISOLATION),

    // Hammer curls
    exercise("Dumbbell Hammer Curl", "dumbbell-hammer-curl",
        [M.BICEPS, M.FOREARMS], [], E.DUMBBELL, T.ISOLATION),

    exercise("Rope Hammer Curl", "rope-hammer-curl",
        [M.BICEPS, M.FOREARMS], [], E.CABLE, T.ISOLATION),

    // Other variations
    exercise("Incline Dumbbell Curl", "incline-dumbbell-curl",
        [M.BICEPS], [M.FOREARMS], E.DUMBBELL, T.ISOLATION),

    exercise("Concentration Curl", "concentration-curl",
        [M.BICEPS], [M.FOREARMS], E.DUMBBELL, T.ISOLATION)
];

// ============================================================
// TRICEPS
// ============================================================

const triceps: ExerciseDefinition[] = [
    // Pushdowns
    exercise("Rope Pushdown", "rope-pushdown",
        [M.TRICEPS], [], E.CABLE, T.ISOLATION),

    exercise("Straight Bar Pushdown", "straight-bar-pushdown",
        [M.TRICEPS], [], E.CABLE, T.ISOLATION),

    exercise("V Bar Pushdown", "v-bar-pushdown",
        [M.TRICEPS], [], E.CABLE, T.ISOLATION),

    // Extensions
    exercise("Overhead Cable Extension", "overhead-cable-extension",
        [M.TRICEPS], [], E.CABLE, T.ISOLATION),

    exercise("Overhead Dumbbell Extension", "overhead-dumbbell-extension",
        [M.TRICEPS], [], E.DUMBBELL, T.ISOLATION),

    exercise("Skull Crusher", "skull-crusher",
        [M.TRICEPS], [], E.EZ_BAR, T.ISOLATION),

    // Compound and calisthenics
    exercise("Close Grip Bench Press", "close-grip-bench-press",
        [M.TRICEPS], [M.CHEST, M.SHOULDERS],
        E.BARBELL, T.COMPOUND),

    exercise("Diamond Push Ups", "diamond-push-ups",
        [M.TRICEPS, M.CHEST], [M.SHOULDERS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS)
];

// ============================================================
// FOREARMS AND GRIP
// ============================================================

const forearms: ExerciseDefinition[] = [
    // Wrist flexors
    exercise("Dumbbell Wrist Curl", "dumbbell-wrist-curl",
        [M.FOREARMS], [], E.DUMBBELL, T.ISOLATION),

    exercise("Barbell Wrist Curl", "barbell-wrist-curl",
        [M.FOREARMS], [], E.BARBELL, T.ISOLATION),

    // Wrist extensors
    exercise("Reverse Dumbbell Wrist Curl", "reverse-dumbbell-wrist-curl",
        [M.FOREARMS], [], E.DUMBBELL, T.ISOLATION),

    exercise("Reverse Barbell Wrist Curl", "reverse-barbell-wrist-curl",
        [M.FOREARMS], [], E.BARBELL, T.ISOLATION),

    exercise("Reverse EZ Bar Curl", "reverse-ez-bar-curl",
        [M.FOREARMS], [M.BICEPS], E.EZ_BAR, T.ISOLATION),

    // Grip and functional strength
    exercise("Dead Hang", "dead-hang",
        [M.FOREARMS], [M.SHOULDERS],
        E.BODYWEIGHT, T.CALISTHENICS, R.DURATION),

    exercise("Farmers Walk", "farmers-walk",
        [M.FOREARMS], [M.BACK, M.ABS],
        E.DUMBBELL, T.COMPOUND, R.WEIGHT_DURATION),

    exercise("Plate Pinch Hold", "plate-pinch-hold",
        [M.FOREARMS], [],
        E.WEIGHT_PLATE, T.ISOLATION, R.WEIGHT_DURATION)
];

// ============================================================
// QUADS
// ============================================================

const quads: ExerciseDefinition[] = [
    // Squat patterns
    exercise("Barbell Squat", "barbell-squat",
        [M.QUADS, M.GLUTES], [M.ABS], E.BARBELL, T.COMPOUND),

    exercise("Leg Press", "leg-press",
        [M.QUADS, M.GLUTES], [], E.MACHINE, T.COMPOUND),

    exercise("Hack Squat", "hack-squat",
        [M.QUADS], [M.GLUTES], E.MACHINE, T.COMPOUND),

    exercise("Goblet Squat", "goblet-squat",
        [M.QUADS, M.GLUTES], [M.ABS], E.DUMBBELL, T.COMPOUND),

    // Single-leg exercises
    exercise("Bulgarian Split Squat", "bulgarian-split-squat",
        [M.QUADS, M.GLUTES], [M.ABS], E.DUMBBELL, T.COMPOUND),

    exercise("Walking Lunges", "walking-lunges",
        [M.QUADS, M.GLUTES], [M.ABS], E.DUMBBELL, T.COMPOUND),

    exercise("Reverse Lunges", "reverse-lunges",
        [M.QUADS, M.GLUTES], [M.ABS], E.DUMBBELL, T.COMPOUND),

    exercise("Assisted Pistol Squat", "assisted-pistol-squat",
        [M.QUADS, M.GLUTES], [M.ABS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS),

    // Isolation
    exercise("Leg Extension", "leg-extension",
        [M.QUADS], [], E.MACHINE, T.ISOLATION)
];

// ============================================================
// HAMSTRINGS
// ============================================================

const hamstrings: ExerciseDefinition[] = [
    // Hip hinge
    exercise("Romanian Deadlift", "romanian-deadlift",
        [M.HAMSTRINGS, M.GLUTES], [M.BACK, M.FOREARMS],
        E.BARBELL, T.COMPOUND),

    exercise("Dumbbell Romanian Deadlift", "dumbbell-romanian-deadlift",
        [M.HAMSTRINGS, M.GLUTES], [M.BACK, M.FOREARMS],
        E.DUMBBELL, T.COMPOUND),

    // Leg curls
    exercise("Seated Leg Curl", "seated-leg-curl",
        [M.HAMSTRINGS], [], E.MACHINE, T.ISOLATION),

    exercise("Lying Leg Curl", "lying-leg-curl",
        [M.HAMSTRINGS], [], E.MACHINE, T.ISOLATION),

    exercise("Standing Leg Curl", "standing-leg-curl",
        [M.HAMSTRINGS], [], E.MACHINE, T.ISOLATION)
];

// ============================================================
// GLUTES
// ============================================================

const glutes: ExerciseDefinition[] = [
    exercise("Barbell Hip Thrust", "barbell-hip-thrust",
        [M.GLUTES], [M.HAMSTRINGS], E.BARBELL, T.COMPOUND),

    exercise("Machine Hip Thrust", "machine-hip-thrust",
        [M.GLUTES], [M.HAMSTRINGS], E.MACHINE, T.COMPOUND),

    exercise("Glute Bridge", "glute-bridge",
        [M.GLUTES], [M.HAMSTRINGS],
        E.BODYWEIGHT, T.COMPOUND, R.REPS),

    exercise("Cable Glute Kickback", "cable-glute-kickback",
        [M.GLUTES], [], E.CABLE, T.ISOLATION),

    exercise("Hip Abduction Machine", "hip-abduction-machine",
        [M.GLUTES], [], E.MACHINE, T.ISOLATION)
];

// ============================================================
// CALVES
// ============================================================

const calves: ExerciseDefinition[] = [
    exercise("Standing Calf Raise", "standing-calf-raise",
        [M.CALVES], [], E.MACHINE, T.ISOLATION),

    exercise("Dumbbell Calf Raise", "dumbbell-calf-raise",
        [M.CALVES], [], E.DUMBBELL, T.ISOLATION),

    exercise("Leg Press Calf Raise", "leg-press-calf-raise",
        [M.CALVES], [], E.MACHINE, T.ISOLATION),

    // Seated calf raise emphasizes the soleus
    exercise("Seated Calf Raise", "seated-calf-raise",
        [M.CALVES], [], E.MACHINE, T.ISOLATION)
];

// ============================================================
// ABS AND CORE
// ============================================================

const abs: ExerciseDefinition[] = [
    // Crunch patterns
    exercise("Abdominal Crunch Machine", "abdominal-crunch-machine",
        [M.ABS], [], E.MACHINE, T.ISOLATION),

    exercise("Cable Crunch", "cable-crunch",
        [M.ABS], [], E.CABLE, T.ISOLATION),

    exercise("Floor Crunch", "floor-crunch",
        [M.ABS], [], E.BODYWEIGHT, T.ISOLATION, R.REPS),

    // Leg raise patterns
    exercise("Hanging Leg Raise", "hanging-leg-raise",
        [M.ABS], [M.FOREARMS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS),

    exercise("Hanging Knee Raise", "hanging-knee-raise",
        [M.ABS], [M.FOREARMS],
        E.BODYWEIGHT, T.CALISTHENICS, R.REPS),

    exercise("Reverse Crunch", "reverse-crunch",
        [M.ABS], [], E.BODYWEIGHT, T.ISOLATION, R.REPS),

    // Core stability
    exercise("Plank", "plank",
        [M.ABS], [M.SHOULDERS],
        E.BODYWEIGHT, T.ISOLATION, R.DURATION),

    exercise("Side Plank", "side-plank",
        [M.ABS], [M.SHOULDERS],
        E.BODYWEIGHT, T.ISOLATION, R.DURATION),

    exercise("Pallof Press", "pallof-press",
        [M.ABS], [], E.CABLE, T.COMPOUND),

    // Calisthenics
    exercise("Tuck L Sit", "tuck-l-sit",
        [M.ABS], [M.SHOULDERS, M.TRICEPS],
        E.BODYWEIGHT, T.CALISTHENICS, R.DURATION),

    exercise("Hollow Body Hold", "hollow-body-hold",
        [M.ABS], [], E.BODYWEIGHT, T.CALISTHENICS, R.DURATION)
];

// Additional equipment, cardio, calisthenics and mobility.
const expanded: ExerciseDefinition[] = [
    exercise("Kettlebell Goblet Squat", "kettlebell-goblet-squat", [M.QUADS, M.GLUTES], [M.ABS], E.KETTLEBELL, T.COMPOUND),
    exercise("Kettlebell Deadlift", "kettlebell-deadlift", [M.GLUTES, M.HAMSTRINGS], [M.BACK], E.KETTLEBELL, T.COMPOUND),
    exercise("Kettlebell Swing", "kettlebell-swing", [M.GLUTES, M.HAMSTRINGS], [M.ABS], E.KETTLEBELL, T.COMPOUND),
    exercise("Kettlebell Press", "kettlebell-press", [M.SHOULDERS], [M.TRICEPS, M.ABS], E.KETTLEBELL, T.COMPOUND),
    exercise("Band Row", "band-row", [M.BACK], [M.BICEPS], E.RESISTANCE_BAND, T.COMPOUND, R.RESISTANCE_REPS),
    exercise("Band Pulldown", "band-pulldown", [M.BACK], [M.BICEPS], E.RESISTANCE_BAND, T.COMPOUND, R.RESISTANCE_REPS),
    exercise("Band Curl", "band-curl", [M.BICEPS], [M.FOREARMS], E.RESISTANCE_BAND, T.ISOLATION, R.RESISTANCE_REPS),
    exercise("Band Overhead Press", "band-overhead-press", [M.SHOULDERS], [M.TRICEPS], E.RESISTANCE_BAND, T.COMPOUND, R.RESISTANCE_REPS),
    exercise("Band Triceps Extension", "band-triceps-extension", [M.TRICEPS], [], E.RESISTANCE_BAND, T.ISOLATION, R.RESISTANCE_REPS),
    exercise("Band Pull Apart", "band-pull-apart", [M.SHOULDERS], [M.BACK], E.RESISTANCE_BAND, T.ISOLATION, R.RESISTANCE_REPS),
    exercise("Band Lateral Walk", "band-lateral-walk", [M.GLUTES], [M.QUADS], E.RESISTANCE_BAND, T.ISOLATION, R.RESISTANCE_REPS),
    exercise("Hip Adduction Machine", "hip-adduction-machine", [M.ADDUCTORS], [], E.MACHINE, T.ISOLATION),
    exercise("Bodyweight Squat", "bodyweight-squat", [M.QUADS, M.GLUTES], [M.ABS], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Bodyweight Reverse Lunge", "bodyweight-reverse-lunge", [M.QUADS, M.GLUTES], [M.HAMSTRINGS], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Single Leg Calf Raise", "single-leg-calf-raise", [M.CALVES], [], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Incline Push Ups", "incline-push-ups", [M.CHEST], [M.TRICEPS, M.SHOULDERS], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Assisted Pull Ups", "assisted-pull-ups", [M.BACK], [M.BICEPS], E.MACHINE, T.CALISTHENICS, R.RESISTANCE_REPS),
    exercise("Inverted Row", "inverted-row", [M.BACK], [M.BICEPS, M.ABS], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Step Ups", "step-ups", [M.QUADS, M.GLUTES], [M.HAMSTRINGS], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Dead Bug", "dead-bug", [M.ABS], [M.HIP_FLEXORS], E.BODYWEIGHT, T.CALISTHENICS, R.REPS),
    exercise("Treadmill Walk", "treadmill-walk", [M.QUADS, M.CALVES], [M.GLUTES, M.HAMSTRINGS], E.TREADMILL, T.CARDIO, R.DURATION_DISTANCE),
    exercise("Treadmill Run", "treadmill-run", [M.QUADS, M.CALVES], [M.GLUTES, M.HAMSTRINGS], E.TREADMILL, T.CARDIO, R.DURATION_DISTANCE),
    exercise("Outdoor Walk", "outdoor-walk", [M.QUADS, M.CALVES], [M.GLUTES, M.HAMSTRINGS], E.BODYWEIGHT, T.CARDIO, R.DURATION_DISTANCE),
    exercise("Outdoor Run", "outdoor-run", [M.QUADS, M.CALVES], [M.GLUTES, M.HAMSTRINGS], E.BODYWEIGHT, T.CARDIO, R.DURATION_DISTANCE),
    exercise("Stationary Bike", "stationary-bike", [M.QUADS], [M.GLUTES, M.HAMSTRINGS], E.STATIONARY_BIKE, T.CARDIO, R.DURATION_RESISTANCE),
    exercise("Rowing Ergometer", "rowing-ergometer", [M.BACK, M.QUADS], [M.GLUTES, M.BICEPS], E.ROWING_MACHINE, T.CARDIO, R.DURATION_DISTANCE),
    exercise("Elliptical", "elliptical", [M.QUADS, M.GLUTES], [M.CALVES], E.ELLIPTICAL, T.CARDIO, R.DURATION_RESISTANCE),
    exercise("Stair Climber", "stair-climber", [M.GLUTES, M.QUADS], [M.CALVES], E.STAIR_CLIMBER, T.CARDIO, R.DURATION),
    exercise("Jump Rope", "jump-rope", [M.CALVES], [M.SHOULDERS, M.FOREARMS], E.JUMP_ROPE, T.CARDIO, R.DURATION),
    exercise("Standing Hamstring Stretch", "standing-hamstring-stretch", [M.HAMSTRINGS], [], E.BODYWEIGHT, T.MOBILITY, R.DURATION),
    exercise("Hip Flexor Stretch", "hip-flexor-stretch", [M.HIP_FLEXORS], [M.QUADS], E.BODYWEIGHT, T.MOBILITY, R.DURATION),
    exercise("Wall Calf Stretch", "wall-calf-stretch", [M.CALVES], [], E.BODYWEIGHT, T.MOBILITY, R.DURATION),
    exercise("Thoracic Rotation", "thoracic-rotation", [M.BACK], [M.ABS], E.BODYWEIGHT, T.MOBILITY, R.REPS),
    exercise("Cat Cow", "cat-cow", [M.BACK], [M.ABS], E.BODYWEIGHT, T.MOBILITY, R.REPS),
    exercise("Shoulder Wall Slide", "shoulder-wall-slide", [M.SHOULDERS], [M.BACK], E.BODYWEIGHT, T.MOBILITY, R.REPS),
    exercise("Hip 90-90 Switch", "hip-90-90-switch", [M.GLUTES, M.HIP_FLEXORS], [M.ADDUCTORS], E.BODYWEIGHT, T.MOBILITY, R.REPS),
    exercise("Doorway Chest Stretch", "doorway-chest-stretch", [M.CHEST], [M.SHOULDERS], E.BODYWEIGHT, T.MOBILITY, R.DURATION)
];

// ============================================================
// ALTERNATIVE GROUPS
// ============================================================

// General alternatives represent similar movements.
// Workout plan slots determine appropriate substitutions.
// Every exercise in a group lists the others as alternatives.
// Multiple groups are supported without duplicate alternatives.

const alternativeGroups: readonly (readonly Slug[])[] = [
    ["treadmill-walk", "outdoor-walk"],
    ["treadmill-run", "outdoor-run"],
    ["push-ups", "incline-push-ups"],
    ["pull-ups", "assisted-pull-ups", "band-pulldown"],
    ["bodyweight-squat", "goblet-squat", "kettlebell-goblet-squat"],
    ["reverse-lunges", "bodyweight-reverse-lunge"],
    ["single-leg-calf-raise", "standing-calf-raise"],
    ["bird-dog", "dead-bug"],
    ["band-row", "inverted-row", "seated-cable-row"],
    ["band-curl", "dumbbell-curl"],
    ["band-overhead-press", "kettlebell-press", "dumbbell-shoulder-press"],
    ["band-triceps-extension", "overhead-dumbbell-extension"],
    ["band-pull-apart", "cable-rear-delt-fly"],
    ["band-lateral-walk", "hip-abduction-machine"],
    ["kettlebell-deadlift", "conventional-deadlift"],
    // Chest
    [
        "barbell-bench-press",
        "dumbbell-bench-press",
        "chest-press-machine"
    ],
    [
        "incline-dumbbell-press",
        "incline-barbell-press",
        "incline-chest-press-machine"
    ],
    [
        "cable-chest-fly",
        "pec-deck-fly",
        "dumbbell-fly"
    ],

    // Shoulders
    [
        "dumbbell-shoulder-press",
        "barbell-overhead-press",
        "machine-shoulder-press"
    ],
    [
        "dumbbell-lateral-raise",
        "cable-lateral-raise",
        "machine-lateral-raise"
    ],
    [
        "reverse-pec-deck",
        "cable-rear-delt-fly",
        "dumbbell-rear-delt-fly"
    ],

    // Back
    [
        "pull-ups",
        "chin-ups",
        "lat-pulldown",
        "neutral-grip-pulldown"
    ],
    [
        "mid-row-machine",
        "seated-cable-row",
        "single-arm-dumbbell-row",
        "barbell-row",
        "chest-supported-dumbbell-row"
    ],
    [
        "dumbbell-shrugs",
        "barbell-shrugs",
        "cable-shrugs"
    ],

    // Biceps
    [
        "straight-bar-curl",
        "ez-bar-curl",
        "dumbbell-curl",
        "cable-curl"
    ],
    [
        "preacher-curl-machine",
        "ez-bar-preacher-curl",
        "dumbbell-preacher-curl"
    ],
    [
        "dumbbell-hammer-curl",
        "rope-hammer-curl"
    ],

    // Triceps
    [
        "rope-pushdown",
        "straight-bar-pushdown",
        "v-bar-pushdown"
    ],
    [
        "overhead-cable-extension",
        "overhead-dumbbell-extension",
        "skull-crusher"
    ],

    // Forearms
    [
        "dumbbell-wrist-curl",
        "barbell-wrist-curl"
    ],
    [
        "reverse-dumbbell-wrist-curl",
        "reverse-barbell-wrist-curl"
    ],

    // Quads
    [
        "barbell-squat",
        "leg-press",
        "hack-squat",
        "goblet-squat"
    ],
    [
        "bulgarian-split-squat",
        "walking-lunges",
        "reverse-lunges"
    ],

    // Hamstrings
    [
        "romanian-deadlift",
        "dumbbell-romanian-deadlift"
    ],
    [
        "seated-leg-curl",
        "lying-leg-curl",
        "standing-leg-curl"
    ],

    // Glutes
    [
        "barbell-hip-thrust",
        "machine-hip-thrust"
    ],

    // Calves
    [
        "standing-calf-raise",
        "dumbbell-calf-raise",
        "leg-press-calf-raise"
    ],

    // Abs
    [
        "abdominal-crunch-machine",
        "cable-crunch",
        "floor-crunch"
    ],
    [
        "hanging-leg-raise",
        "hanging-knee-raise",
        "reverse-crunch"
    ]
];

// ============================================================
// VALIDATION
// ============================================================

const assertValid = (
    definitions: readonly ExerciseDefinition[],
    groups: readonly (readonly Slug[])[]
): void => {

    const known = new Set<Slug>();

    for (const { slug, primaryMuscles } of definitions) {

        // Validate slug format
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            throw new Error(
                `[exerciseSeed] Invalid slug: "${slug}"`
            );
        }

        // Ensure every exercise targets a muscle
        if (primaryMuscles.length === 0) {
            throw new Error(
                `[exerciseSeed] Missing primary muscles: "${slug}"`
            );
        }

        // Prevent duplicate exercises
        if (known.has(slug)) {
            throw new Error(
                `[exerciseSeed] Duplicate slug: "${slug}"`
            );
        }

        known.add(slug);
    }

    for (const group of groups) {

        // Validate alternative groups
        if (
            group.length < 2 ||
            new Set(group).size !== group.length
        ) {
            throw new Error(
                `[exerciseSeed] Invalid alternative group: ${group.join(", ")}`
            );
        }

        // Ensure every alternative exists
        for (const slug of group) {
            if (!known.has(slug)) {
                throw new Error(
                    `[exerciseSeed] Unknown slug in alternative group: "${slug}"`
                );
            }
        }
    }
};

// ============================================================
// GENERATE ALTERNATIVES
// ============================================================

const withAlternatives = (
    definitions: readonly ExerciseDefinition[],
    groups: readonly (readonly Slug[])[]
): IExercise[] => {

    const alternativesBySlug = new Map<Slug, Set<Slug>>();

    for (const group of groups) {
        for (const slug of group) {

            const alternatives =
                alternativesBySlug.get(slug) ?? new Set<Slug>();

            for (const other of group) {
                if (other !== slug) {
                    alternatives.add(other);
                }
            }

            alternativesBySlug.set(slug, alternatives);
        }
    }

    return definitions.map(definition => ({
        ...definition,
        ...exerciseMetadata(definition),
        alternatives: [
            ...(alternativesBySlug.get(definition.slug) ?? [])
        ]
    }));
};

// ============================================================
// COMBINE ALL EXERCISES
// ============================================================

const definitions: ExerciseDefinition[] = [
    ...chest,
    ...shoulders,
    ...back,
    ...biceps,
    ...triceps,
    ...forearms,
    ...quads,
    ...hamstrings,
    ...glutes,
    ...calves,
    ...abs,
    ...expanded
];

// Validate before generating seed data
assertValid(definitions, alternativeGroups);

// Export final exercise library
export const exerciseSeed: IExercise[] =
    expandLibrary(withAlternatives(definitions, alternativeGroups));
assertValid(exerciseSeed, alternativeGroups);