// Only reviewed, version-controlled summaries can enter the generation context.
const papers = {
    lifting: [
        "ACSM",
        "2009-03",
        "Progression models in resistance training for healthy adults",
        "19204579",
        "Adapt frequency, exercise order and progressive loading to experience and goals. Multi-joint movements can precede isolation work.",
    ],
    recovery: [
        "ECSS and ACSM",
        "2013-01",
        "Prevention, diagnosis, and treatment of the overtraining syndrome",
        "23247672",
        "Consider recovery alongside overload. Performance and fatigue alone cannot diagnose overtraining.",
    ],
    sleep: [
        "AASM and SRS",
        "2015-06",
        "Recommended amount of sleep for a healthy adult",
        "26039963",
        "Regular adequate sleep supports adult health and performance.",
    ],
    nutrition: [
        "ISSN",
        "2017-06",
        "Protein and exercise",
        "28642676",
        "Resistance exercise and adequate dietary protein together support muscle protein synthesis.",
    ],
    composition: [
        "ISSN",
        "2017-06",
        "Diets and body composition",
        "28630601",
        "Fat loss generally involves a sustained energy deficit. Body composition methods have limitations.",
    ],
    activity: [
        "WHO",
        "2020-11",
        "Guidelines on physical activity and sedentary behaviour",
        "",
        "Include aerobic and muscle-strengthening activities and build up gradually.",
    ],
};
type Topic = keyof typeof papers;
export function retrieve(topics: Topic[]) {
    return topics.slice(0, 2).map((topic) => {
        if (!Object.hasOwn(papers, topic)) throw Error("Unknown topic");
        const [organization, publicationDate, title, id, summary] = papers[topic];
        return {
            organization,
            publicationDate,
            title,
            summary,
            section: id ? "Abstract" : "Adults",
            url: id
                ? "https://pubmed.ncbi.nlm.nih.gov/" + id + "/"
                : "https://www.who.int/publications/i/item/9789240015128",
        };
    });
}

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
            ],
            [
                "balance",
                "Is my workout split balanced?",
                "Check indirect work before adding isolation sets.",
                "lifting",
                "recovery",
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
                "Compare exposure days across complete rotations.",
                "lifting",
            ],
            [
                "add",
                "Which exercises should I consider adding?",
                "Review the equipment-compatible options for underrepresented movements.",
                "lifting",
            ],
            [
                "improve",
                "How can I improve my current workout program?",
                "Place priority movements earlier in the session.",
                "lifting",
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
            ],
            [
                "return",
                "How should I return after a training break?",
                "Restart with familiar movements and build back gradually.",
                "activity",
                "lifting",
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
            [
                "growth",
                "How can I support muscle growth?",
                "Pair consistent resistance work with protein-rich meals.",
                "lifting",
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
                "lifting",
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
                "Start with familiar exercises on your available days.",
                "activity",
                "lifting",
            ],
        ],
    ),
];
export type Question = (typeof questions)[number];
