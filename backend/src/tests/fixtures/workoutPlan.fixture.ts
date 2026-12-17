import { WorkoutSplit } from "../../types/workoutPlan.types.ts";

import type {
    IWorkoutPlan
} from "../../types/workoutPlan.types.ts";


export const testWorkoutPlans: Omit<IWorkoutPlan, "userId">[] = [
    {
        name: "Chest and Shoulders",
        split: WorkoutSplit.CHEST_SHOULDERS,
        day: 1,
        exercises: [
            {
                name: "Flat Chest Press",
                sets: 3,
                options: [
                    {
                        exerciseSlug: "barbell-bench-press",
                        minReps: 6,
                        maxReps: 10,
                        restSeconds: 90,
                        perSide: false
                    },
                    {
                        exerciseSlug: "dumbbell-bench-press",
                        minReps: 8,
                        maxReps: 12,
                        restSeconds: 90,
                        perSide: false
                    }
                ]
            }
        ]
    },
    {
        name: "Back and Rear Delts",
        split: WorkoutSplit.BACK,
        day: 2,
        exercises: [
            {
                name: "Vertical Pull",
                sets: 3,
                options: [
                    {
                        exerciseSlug: "lat-pulldown",
                        minReps: 8,
                        maxReps: 12,
                        restSeconds: 90,
                        perSide: false
                    }
                ]
            }
        ]
    },
    {
        name: "Legs and Abs",
        split: WorkoutSplit.LEGS_ABS,
        day: 3,
        exercises: [
            {
                name: "Main Leg Compound",
                sets: 3,
                options: [
                    {
                        exerciseSlug: "barbell-squat",
                        minReps: 6,
                        maxReps: 10,
                        restSeconds: 120,
                        perSide: false
                    }
                ]
            }
        ]
    },
    {
        name: "Arms",
        split: WorkoutSplit.ARMS,
        day: 4,
        exercises: [
            {
                name: "Hammer Curl",
                sets: 3,
                options: [
                    {
                        exerciseSlug: "dumbbell-hammer-curl",
                        minReps: 8,
                        maxReps: 12,
                        restSeconds: 60,
                        perSide: false
                    }
                ]
            }
        ]
    }
];