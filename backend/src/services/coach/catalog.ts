import type { Topic } from "./knowledge.ts";
export { retrieve } from "./knowledge.ts";

function group(
    category: string,
    context: string[],
    analytics: string[],
    rows: [string, string, string, ...Topic[]][],
) {
    return rows.map(([id, text, action, ...topics]) => ({
        id,
        category,
        text,
        context,
        analytics,
        action,
        topics,
        ai: !!topics.length,
        rag: !!topics.length,
        optionalParameters: category === "strength" ? ["exerciseSlug"] : [],
    }));
}
export const questions = [
    ...group(
        "body",
        ["measurements", "targets"],
        ["circumference estimate or target change"],
        [
            ["fat", "What is my estimated body fat percentage?", ""],
            ["composition", "How is my body composition changing?", ""],
            ["weight", "Am I progressing towards my target weight?", ""],
            ["waist", "Am I progressing towards my target waist measurement?", ""],
        ],
    ),
    ...group(
        "strength",
        ["exercise history"],
        ["lifetime records", "daily peaks"],
        [
            ["level", "What is my current strength level?", ""],
            ["improving", "Which exercises am I improving in?", ""],
            ["declining", "Which exercises need improvement?", ""],
            [
                "plateau",
                "Am I experiencing a strength plateau?",
                "Compare several sessions at similar effort before changing the load.",
                "lifting",
                "recovery",
            ],
            ["change", "How has my strength changed over time?", ""],
        ],
    ),
    ...group(
        "workout",
        ["program", "equipment", "goals"],
        ["muscle exposure", "effort"],
        [
            [
                "neglect",
                "Which muscle groups am I neglecting?",
                "Review muscles with no logged exposure against your planned rotation.",
                "lifting",
                "overlap",
            ],
            [
                "balance",
                "Is my workout split balanced?",
                "Check indirect work before adding isolation sets.",
                "lifting",
                "overlap",
            ],
            [
                "excess",
                "Am I training too much?",
                "Compare recent effort with recovery before adding work.",
                "recovery",
            ],
            [
                "frequency",
                "Am I training each muscle group frequently enough?",
                "Compare exposure days across complete rotations. Check weekly volume before adding days.",
                "lifting",
                "dose",
            ],
            [
                "add",
                "Which exercises should I consider adding?",
                "For substitutions, match the movement pattern and target muscles to available equipment.",
                "lifting",
                "overlap",
            ],
            [
                "improve",
                "How can I improve my current workout program?",
                "Place priority movements earlier in the session.",
                "lifting",
                "split",
            ],
        ],
    ),
    ...group(
        "recovery",
        ["sessions", "feedback"],
        ["workload", "effort", "rest"],
        [
            [
                "deload",
                "Do I need a deload?",
                "Consider an easier session if effort stays unusually high.",
                "recovery",
                "deload",
            ],
            [
                "fatigue",
                "Am I showing signs of accumulated fatigue?",
                "Track energy and fatigue alongside performance over several sessions.",
                "recovery",
            ],
            [
                "recover",
                "How can I improve my recovery?",
                "Protect a consistent sleep window between sessions.",
                "sleep",
                "recovery",
            ],
            [
                "reduce",
                "Should I reduce my training volume?",
                "Review optional sets first if fatigue persists.",
                "recovery",
                "dose",
            ],
            [
                "return",
                "How should I return after a training break?",
                "Restart with familiar movements and build back gradually.",
                "activity",
                "safety",
            ],
        ],
    ),
    ...group(
        "progress",
        ["sessions", "goals"],
        ["attendance", "working sets"],
        [
            ["week", "How was my training this week?", ""],
            ["month", "How was my training this month?", ""],
            [
                "goals",
                "Am I progressing towards my fitness goals?",
                "Compare attendance with a goal-specific performance marker.",
                "lifting",
                "activity",
            ],
            ["consistency", "How consistent is my training?", ""],
            [
                "focus",
                "What should I focus on next?",
                "Choose one repeatable session to anchor your week.",
                "activity",
            ],
        ],
    ),
    ...group(
        "general",
        ["goals"],
        [],
        [
            ["effort", "How do RPE and RIR relate?", "Compare effort on similar movements.", "effort"],
            ["fuel", "How should I fuel training?", "Plan food and fluids around training.", "fuel", "diet"],
            [
                "trends",
                "How should I interpret weight and waist trends?",
                "Compare consistent measurements over time.",
                "waist",
                "composition",
            ],
            [
                "safe",
                "How can I start exercising safely?",
                "Stop for chest pain or fainting and seek emergency help.",
                "safety",
                "activity",
            ],
            [
                "bodyweight",
                "How can I progress in calisthenics?",
                "Choose a variation you can control.",
                "bodyweight",
                "lifting",
            ],
            [
                "growth",
                "How can I support muscle growth?",
                "Pair consistent resistance work with protein-rich meals.",
                "dose",
                "nutrition",
            ],
            [
                "loss",
                "How can I support fat loss?",
                "Choose a sustainable eating pattern and regular activity.",
                "composition",
                "activity",
            ],
            [
                "protein",
                "How important is protein for my goal?",
                "Include a protein source in regular meals.",
                "nutrition",
            ],
            [
                "sleep",
                "How can sleep affect my recovery?",
                "Keep your bedtime consistent and monitor next-day energy.",
                "sleep",
            ],
            [
                "cardio",
                "How can I balance strength training and cardio?",
                "Schedule manageable aerobic work around priority lifting sessions.",
                "activity",
                "concurrent",
            ],
        ],
    ),
    ...group(
        "onboarding",
        ["goals", "experience", "equipment", "schedule"],
        ["previous strength"],
        [
            [
                "start",
                "How should I start with my preferences?",
                "Start with familiar exercises on your available days. Practice controlled technique before adding load.",
                "activity",
                "lifting",
            ],
        ],
    ),
];
export type Question = (typeof questions)[number];
