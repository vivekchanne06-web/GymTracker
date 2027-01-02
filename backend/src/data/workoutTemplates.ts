import { MuscleGroup as M } from "../types/exercise.types.ts";

import type {
    IWorkoutDay,
    IWorkoutExercise,
    IWorkoutExerciseOption
} from "../types/workoutPlan.types.ts";

type TemplateSlot = Omit<IWorkoutExercise, "options"> & {
    options: Array<
        Omit<IWorkoutExerciseOption, "perSide">
    >;
};

type TemplateDay = Omit<IWorkoutDay, "_id" | "exercises"> & {
    exercises: TemplateSlot[];
};

interface WorkoutTemplate {
    id: string;
    name: string;
    description: string;
    version: number;
    days: TemplateDay[];
}

function reps(
    name: string,
    slugs: string[],
    sets = 3,
    minReps = 8,
    maxReps = 12,
    restSeconds = 90
): TemplateSlot {
    return {
        name,
        sets,
        options: slugs.map(exerciseSlug => ({
            exerciseSlug,
            minReps,
            maxReps,
            restSeconds
        }))
    };
}

function duration(
    name: string,
    slugs: string[],
    sets: number,
    minDuration: number,
    maxDuration: number
): TemplateSlot {
    return {
        name,
        sets,
        options: slugs.map(exerciseSlug => ({
            exerciseSlug,
            minDuration,
            maxDuration,
            restSeconds: 60
        }))
    };
}

function day(
    name: string,
    muscleGroups: M[],
    exercises: TemplateSlot[]
): TemplateDay {
    return { name, muscleGroups, exercises };
}

function template(
    id: string,
    name: string,
    description: string,
    days: TemplateDay[]
): WorkoutTemplate {
    return { id, name, description, version: 1, days };
}

const push = day("Push", [M.CHEST, M.SHOULDERS, M.TRICEPS], [
    reps("Chest Press", ["barbell-bench-press", "dumbbell-bench-press"]),
    reps("Shoulder Press", ["dumbbell-shoulder-press", "machine-shoulder-press"]),
    reps("Lateral Raise", ["dumbbell-lateral-raise"]),
    reps("Triceps", ["rope-pushdown"])
]);

const pull = day("Pull", [M.BACK, M.BICEPS], [
    reps("Vertical Pull", ["lat-pulldown", "pull-ups"]),
    reps("Row", ["seated-cable-row", "mid-row-machine"]),
    reps("Rear Delts", ["face-pull"]),
    reps("Biceps", ["dumbbell-curl", "ez-bar-curl"])
]);

const legs = day("Legs", [M.QUADS, M.HAMSTRINGS, M.GLUTES, M.CALVES], [
    reps("Squat", ["barbell-squat", "leg-press"]),
    reps("Romanian Deadlift", ["romanian-deadlift"]),
    reps("Leg Curl", ["seated-leg-curl"]),
    reps("Calves", ["standing-calf-raise"])
]);

const upper = day("Upper Body", [M.CHEST, M.BACK, M.SHOULDERS, M.BICEPS, M.TRICEPS], [
    reps("Chest Press", ["barbell-bench-press"]),
    reps("Row", ["seated-cable-row"]),
    reps("Shoulder Press", ["dumbbell-shoulder-press"]),
    reps("Biceps", ["dumbbell-curl"]),
    reps("Triceps", ["rope-pushdown"])
]);

const templates: WorkoutTemplate[] = [

    template("full-body", "Full Body", "Whole-body training routine", [
        day("Full Body", [M.CHEST, M.BACK, M.QUADS, M.SHOULDERS, M.ABS], [
            reps("Squat", ["goblet-squat", "barbell-squat"]),
            reps("Chest Press", ["dumbbell-bench-press", "push-ups"]),
            reps("Row", ["seated-cable-row"]),
            reps("Shoulder Press", ["dumbbell-shoulder-press"]),
            duration("Core", ["plank"], 2, 20, 40)
        ])
    ]),

    template("upper-lower", "Upper/Lower", "Alternating upper and lower body training", [
        upper,
        legs
    ]),

    template("push-pull-legs", "Push Pull Legs", "Three-day muscle group rotation", [
        push,
        pull,
        legs
    ]),

    template("bro-split", "Bro Split", "Individual muscle group training days", [
        day("Chest", [M.CHEST], [
            reps("Bench Press", ["barbell-bench-press"]),
            reps("Incline Press", ["incline-dumbbell-press"]),
            reps("Chest Fly", ["cable-chest-fly"])
        ]),
        pull,
        legs,
        day("Shoulders", [M.SHOULDERS], [
            reps("Shoulder Press", ["dumbbell-shoulder-press"]),
            reps("Lateral Raise", ["cable-lateral-raise"]),
            reps("Rear Delts", ["reverse-pec-deck"])
        ]),
        day("Arms", [M.BICEPS, M.TRICEPS, M.FOREARMS], [
            reps("Biceps", ["ez-bar-curl"]),
            reps("Hammer Curl", ["dumbbell-hammer-curl"]),
            reps("Triceps", ["rope-pushdown"]),
            reps("Forearms", ["dumbbell-wrist-curl"])
        ])
    ]),

    template("arnold-split", "Arnold Split", "Chest/back, shoulders/arms and legs", [
        day("Chest and Back", [M.CHEST, M.BACK], [
            reps("Bench Press", ["barbell-bench-press"]),
            reps("Incline Press", ["incline-dumbbell-press"]),
            reps("Vertical Pull", ["lat-pulldown"]),
            reps("Row", ["barbell-row"])
        ]),
        day("Shoulders and Arms", [M.SHOULDERS, M.BICEPS, M.TRICEPS], [
            reps("Shoulder Press", ["dumbbell-shoulder-press"]),
            reps("Lateral Raise", ["dumbbell-lateral-raise"]),
            reps("Biceps", ["ez-bar-curl"]),
            reps("Triceps", ["rope-pushdown"])
        ]),
        legs
    ]),

    template("strength", "Strength Training", "Compound movement-focused routine", [
        day("Squat and Press", [M.QUADS, M.CHEST], [
            reps("Squat", ["barbell-squat"], 3, 3, 6, 180),
            reps("Bench Press", ["barbell-bench-press"], 3, 3, 6, 180)
        ]),
        day("Pull and Press", [M.BACK, M.SHOULDERS, M.GLUTES], [
            reps("Deadlift", ["conventional-deadlift"], 3, 3, 5, 180),
            reps("Overhead Press", ["barbell-overhead-press"], 3, 4, 6, 150),
            reps("Row", ["barbell-row"], 3, 5, 8, 120)
        ])
    ]),

    template("powerbuilding", "Powerbuilding", "Strength and muscle-building combination", [
        day("Upper Strength", [M.CHEST, M.BACK], [
            reps("Bench Press", ["barbell-bench-press"], 3, 4, 6, 180),
            reps("Row", ["barbell-row"], 3, 5, 8, 120)
        ]),
        day("Lower Strength", [M.QUADS, M.GLUTES, M.HAMSTRINGS], [
            reps("Squat", ["barbell-squat"], 3, 4, 6, 180),
            reps("Romanian Deadlift", ["romanian-deadlift"], 3, 6, 8, 120)
        ]),
        upper,
        legs
    ]),

    template("calisthenics", "Calisthenics", "Bodyweight movement-focused training", [
        day("Upper Body Skills", [M.CHEST, M.BACK, M.SHOULDERS], [
            reps("Push Ups", ["push-ups", "incline-push-ups"]),
            reps("Pull Ups", ["pull-ups", "assisted-pull-ups"]),
            reps("Pike Push Ups", ["pike-push-ups"]),
            duration("Core Hold", ["plank"], 2, 20, 40)
        ]),
        day("Lower Body and Core", [M.QUADS, M.GLUTES, M.ABS], [
            reps("Squat", ["bodyweight-squat"]),
            reps("Reverse Lunge", ["bodyweight-reverse-lunge"]),
            reps("Glute Bridge", ["glute-bridge"]),
            duration("Core", ["hollow-body-hold"], 2, 15, 30)
        ])
    ]),

    template("home-workout", "Home Workout", "Bodyweight and resistance band routine", [
        day("Full Body Home", [M.CHEST, M.BACK, M.QUADS, M.ABS], [
            reps("Push Ups", ["push-ups", "incline-push-ups"]),
            reps("Band Row", ["band-row"]),
            reps("Squat", ["bodyweight-squat"]),
            reps("Glute Bridge", ["glute-bridge"]),
            duration("Core", ["plank"], 2, 20, 40)
        ])
    ]),

    template("hybrid", "Hybrid Training", "Strength, cardiovascular activity and mobility", [
        upper,
        legs,
        day("Cardio and Mobility", [], [
            duration("Cardio", ["treadmill-walk", "stationary-bike"], 1, 600, 1200),
            duration("Hamstring Mobility", ["standing-hamstring-stretch"], 2, 20, 30),
            reps("Thoracic Mobility", ["thoracic-rotation"], 2, 8, 12)
        ])
    ]),

    template("custom", "Custom Split", "Build a routine from an empty draft", [])
];

export function listWorkoutTemplates() {
    return structuredClone(templates);
}

export function getWorkoutTemplate(id: string) {
    const result = templates.find(item => item.id === id);

    return result ? structuredClone(result) : null;
}