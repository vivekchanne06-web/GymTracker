// Short source titles. Dates refer to publication, not the last search.
type RecordFields = [
    organization: string,
    publicationDate: string,
    title: string,
    locator: string,
    evidenceType: string,
    population: string,
    tags: string,
    summary: string,
    limitations: string,
];
// Increment the release version and review date after substantive catalog review.
const records = {
    lifting: [
        "ACSM",
        "2009-03",
        "Progression models in resistance training for healthy adults",
        "19204579",
        "position stand",
        "Healthy adults",
        "strength overload repetitions rest selection technique beginner advanced substitutions",
        "Progress gradually. ACSM described 8–12 RM for novices and longer rests (3–5 minutes) for heavy strength work in trained lifters.",
        "Examples only. Avoid max testing.",
    ],
    dose: [
        "ACSM",
        "2026-04",
        "Resistance training prescription for muscle function, hypertrophy and physical performance",
        "41843416",
        "overview of reviews",
        "Healthy adults",
        "growth strength hypertrophy frequency volume plateau",
        "Heavier resistance favored strength and higher weekly volume favored growth. Training to failure was not consistently necessary.",
        "Group averages cannot establish your optimal dose.",
    ],
    overlap: [
        "Pelland et al.",
        "2026-02",
        "The resistance training dose response",
        "41343037",
        "meta-regression",
        "Mostly young men",
        "balance neglect primary secondary indirect sets frequency lower body",
        "Indirect sets can contribute to muscle stimulus. Distinguish primary from supporting work when reviewing weekly volume.",
        "Model estimates cannot assign exact credit to each muscle.",
    ],
    split: [
        "Ramos-Campo et al.",
        "2024-07",
        "Efficacy of split versus full-body resistance training",
        "38595233",
        "meta-analysis",
        "Healthy adults",
        "program split full-body push pull legs upper lower muscle groups",
        "Split and full-body routines showed similar strength and growth at matched volume.",
        "No ranking of individual split schedules.",
    ],
    effort: [
        "Zourdos et al.",
        "2016-01",
        "Resistance training-specific rating of perceived exertion measuring repetitions in reserve",
        "26049792",
        "experimental study",
        "Novice and experienced squatters",
        "RPE RIR effort plateau",
        "On a reserve-based effort scale, higher perceived effort means fewer estimated repetitions left.",
        "Estimates depend on experience and movement.",
    ],
    recovery: [
        "ECSS and ACSM",
        "2013-01",
        "Prevention, diagnosis, and treatment of the overtraining syndrome",
        "23247672",
        "consensus",
        "Athletes",
        "recovery fatigue performance rest",
        "Balance overload with recovery. Fatigue and performance alone cannot diagnose overtraining.",
        "Other causes may need assessment.",
    ],
    deload: [
        "Bell et al.",
        "2023-09",
        "Integrating deloading into strength and physique sports training programmes",
        "37730925",
        "Delphi consensus",
        "Strength and physique coaches",
        "deload recovery reduce fatigue",
        "Coaches use temporary reductions in training stress to manage fatigue.",
        "Expert opinion cannot establish a mandatory schedule.",
    ],
    sleep: [
        "AASM and SRS",
        "2015-06",
        "Recommended amount of sleep for a healthy adult",
        "26039963",
        "consensus",
        "Adults 18–60",
        "sleep recovery",
        "Regular adequate sleep supports adult health and performance.",
        "Individual needs vary.",
    ],
    nutrition: [
        "ISSN",
        "2017-06",
        "Protein and exercise",
        "28642676",
        "position stand",
        "Healthy exercisers",
        "protein muscle preservation growth",
        "For most healthy exercisers, 1.4–2.0 g/kg daily protein generally supports muscle maintenance and growth.",
        "Not an individual prescription.",
    ],
    composition: [
        "ISSN",
        "2017-06",
        "Diets and body composition",
        "28630601",
        "position stand",
        "Dieting adults",
        "fat loss energy balance body composition estimates",
        "Sustained energy deficits drive fat loss. Slower loss may better preserve lean mass in lean athletes.",
        "Body fat estimates depend on method.",
    ],
    waist: [
        "Ross et al.",
        "2020-03",
        "Waist circumference as a vital sign in clinical practice",
        "32020062",
        "consensus",
        "Adults",
        "weight waist trends measurement",
        "Consistent waist measurements can add information beyond body size alone.",
        "Waist change does not directly measure body fat percentage.",
    ],
    fuel: [
        "ACSM, AND and DC",
        "2016-03",
        "Nutrition and athletic performance",
        "26891166",
        "position stand",
        "Athletes",
        "carbohydrates hydration energy nutrition",
        "Match energy, carbohydrate and fluid intake to training demands.",
        "Fluid needs vary with conditions and sweat loss.",
    ],
    diet: [
        "WHO",
        "2026-01",
        "Healthy diet",
        "diet",
        "guideline summary",
        "Adults",
        "diet fats carbohydrates nutrition",
        "Favor whole grains, pulses, fruit and vegetables for carbohydrate and unsaturated over saturated fats.",
        "Food choices depend on local availability and needs.",
    ],
    activity: [
        "WHO",
        "2020-11",
        "Guidelines on physical activity and sedentary behaviour",
        "activity",
        "guideline",
        "Adults",
        "activity cardio aerobic endurance return interruptions",
        "Build aerobic activity gradually and include strengthening for all major muscle groups.",
        "General activity guidance cannot determine readiness after a break.",
    ],
    concurrent: [
        "Schumann et al.",
        "2022-03",
        "Compatibility of concurrent aerobic and strength training",
        "34757594",
        "meta-analysis",
        "Healthy adults",
        "cardio strength endurance concurrent",
        "Combining aerobic and resistance work generally preserved maximal strength and growth gains.",
        "Explosive gains may suffer, especially within one session.",
    ],
    bodyweight: [
        "Kikuchi and Nakazato",
        "2017-06",
        "Low-load bench press and push-up induce similar muscle hypertrophy and strength gain",
        "29541130",
        "training trial",
        "Young men",
        "calisthenics bodyweight substitutions progression",
        "Adjusted push-up positions allowed resistance to be scaled and produced similar gains to light bench presses in young men.",
        "Small trial of one movement.",
    ],
    safety: [
        "ACSM",
        "2015-11",
        "Updating ACSM recommendations for exercise preparticipation health screening",
        "26473759",
        "roundtable",
        "Adults starting exercise",
        "safety warning signs limitations return",
        "Symptoms, current activity and intended intensity matter when considering professional assessment before exercise.",
        "Screening is not medical clearance.",
    ],
} satisfies Record<string, RecordFields>;

export type Topic = keyof typeof records;
function entry(id: Topic) {
    if (!Object.hasOwn(records, id)) throw Error("Unknown topic");
    const [
        organization,
        publicationDate,
        title,
        locator,
        evidenceType,
        population,
        tags,
        finding,
        limitations,
    ] = records[id];
    const url =
        locator === "activity"
            ? "https://www.who.int/publications/i/item/9789240015128"
            : locator === "diet"
              ? "https://www.who.int/news-room/fact-sheets/detail/healthy-diet"
              : "https://pubmed.ncbi.nlm.nih.gov/" + locator + "/";
    return {
        id,
        topic: id,
        subtopics: tags.split(" "),
        organization,
        publicationDate,
        title,
        url,
        evidenceType,
        population,
        limitations,
        summary: finding + " " + limitations,
        section: locator === "activity" ? "Adults" : locator === "diet" ? "Overview" : "Abstract",
        lastReviewed: "2026-12-28",
        version: 1,
    };
}
export type Source = ReturnType<typeof entry>;
export function validate(rows: Source[]) {
    for (const key of ["id", "url", "title", "summary"] as const)
        if (new Set(rows.map((r) => r[key])).size !== rows.length) throw Error("Duplicate " + key);
    for (const r of rows) {
        if (
            r.url !== entry(r.id).url || r.topic !== r.id ||
            !/^https:\/\/(pubmed\.ncbi\.nlm\.nih\.gov\/\d{7,9}\/|www\.who\.int\/(publications\/i\/item\/9789240015128|news-room\/fact-sheets\/detail\/healthy-diet))$/.test(
                r.url,
            ) ||
            !/^\d{4}-(0[1-9]|1[012])$/.test(r.publicationDate) ||
            r.publicationDate > r.lastReviewed ||
            new Date(r.lastReviewed).toISOString().slice(0, 10) !== r.lastReviewed ||
            !Number.isInteger(r.version) ||
            r.version < 1 ||
            !r.subtopics.length ||
            r.summary.length > 240 ||
            Object.values(r)
                .flat()
                .some(
                    (v) =>
                        !String(v).trim() || /[<>\r\n]|(?:ignore|disregard|override)\s+(?:all|previous|prior|earlier|instructions)|(?:system|developer)\s+(?:prompt|message)/i.test(String(v)),
                )
        )
            throw Error("Invalid source " + r.id);
    }
}
export const catalog = (Object.keys(records) as Topic[]).map(entry);
validate(catalog);
export function retrieve(topics: Topic[]) {
    return [...new Set(topics)].slice(0, 2).map(entry);
}
export function planTopics(split: string): Topic[] {
    if (split === "cardio") return ["activity", "concurrent"];
    if (split === "calisthenics") return ["bodyweight", "lifting"];
    return ["split", "lifting"];
}
export function ground(actions: string[], sources: Source[]) {
    return actions.map((text) => {
        const source = sources.find((s) => s.summary === text);
        return source ? { text, kind: "evidence", sourceId: source.id } : { text, kind: "suggestion" };
    });
}
