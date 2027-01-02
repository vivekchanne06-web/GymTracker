import { Muscles } from "../analytics/workload.ts";
import { context } from "../analytics/query.ts";
import { getExerciseBySlug, getExercisesBySlugs } from "../exercise.service.ts";
import { AIConsentError } from "../ai/consent.policy.ts";
import Measurement from "../../models/bodyMeasurement.model.ts";
import Session from "../../models/workoutSession.model.ts";
import Exercise from "../../models/exercise.model.ts";
import { WorkoutProgram } from "../../models/workoutPlan.model.ts";
import { Equipment, MuscleGroup } from "../../types/exercise.types.ts";
import { FitnessGoal, type IProfile } from "../../types/profile.types.ts";
import { performed, working, Sample } from "../../utils/analytics.ts";
import { calculateBodyFat } from "../../utils/bodyComposition.ts";
import { getLocalDate, getWeekBounds } from "../../utils/workoutDate.ts";
import { getProfile } from "../profile.service.ts";
import { getStrengthProfileSummary } from "../analytics/performance.ts";
import type { Question } from "./catalog.ts";

async function body(userId: string, id: string, p: IProfile) {
    if (id === "weight" || id === "waist") {
        const target = id === "weight" ? p.targetWeight : p.targetWaist;
        const readings = await Measurement.find({ userId, [id]: { $gt: 0 } }, { date: 1, [id]: 1, _id: 0 })
            .sort({ date: -1 })
            .limit(2)
            .lean();
        const [a, b] = readings.map((r) => r[id]);
        const change = target && a && b ? Math.abs(b - target) - Math.abs(a - target) : null;
        return {
            evidence: { readings, target, unit: id === "weight" ? "kg" : "in" },
            answer:
                change === null
                    ? "Set a target and log two readings."
                    : change > 0
                      ? "Closer to target."
                      : change < 0
                        ? "Further from target."
                        : "Distance to target unchanged.",
        };
    }
    const rows = await Measurement.find({ userId }, "date waist neck hip bodyFatPercentage")
        .sort({ date: -1 })
        .limit(id === "fat" ? 1 : 10)
        .lean();
    const readings = rows.map((r) => {
        const n = p.height && r.waist && r.neck ? calculateBodyFat(p.gender, p.height, r.waist, r.neck, r.hip) : undefined;
        return {
            date: r.date,
            reported: r.bodyFatPercentage,
            estimated: n && n > 0 && n < 100 ? n : undefined,
        };
    });
    const [a, b] = readings.filter((r) => r.estimated);
    return {
        evidence: { readings },
        answer:
            (a
                ? "Estimated body fat " +
                  a.estimated +
                  "%." +
                  (b
                      ? " Change from previous estimate in percentage points " +
                        Number((a.estimated! - b.estimated!).toFixed(2)) +
                        "."
                      : "")
                : "Need sex, height, waist, neck and for women hip on the same measurement entry.") +
            " US Navy circumference estimate converts height from cm to inches and uses inch girths. Tape placement and body shape affect accuracy. Not a clinical measurement.",
    };
}

export function equipment(p: IProfile) {
    return Object.values(Equipment).filter(
        (e) =>
            e === Equipment.BODYWEIGHT ||
            p.availableEquipment.some((v) => v.trim().toLowerCase() === e.toLowerCase()),
    );
}
export async function library(p: IProfile) {
    return Exercise.find(
        { equipment: { $in: equipment(p) }, isActive: { $ne: false } },
        "slug primaryMuscles secondaryMuscles equipment trackingType difficulty movementPattern exerciseType -_id",
    )
        .sort({ slug: 1 })
        .limit(250)
        .lean();
}
const label = (v?: string) =>
    v &&
    /^(complete beginner|beginner|new|intermediate|advanced|experienced|sedentary|lightly active|active|moderately active|very active|low|moderate|high|full body|upper[ /-]lower|push[ /-]pull[ /-]legs|cardio|calisthenics)$/i.test(
        v,
    )
        ? v
        : undefined;
export async function prepare(userId: string, q: Question, slug?: string) {
    const p = await getProfile(userId);
    if (!p) return { answer: "Complete your profile first.", evidence: {}, blocked: true };
    const { category, id } = q;
    if (category === "body") return body(userId, id, p);
    const goals = p.fitnessGoals.filter((g) => Object.values(FitnessGoal).includes(g));
    if (category === "general") return { answer: q.action, evidence: { goals } };
    const timezone = p.preferences.timezone;
    const today = getLocalDate(timezone);
    const from =
        id === "week" ? getWeekBounds(today).start : id === "month" ? today.slice(0, 8) + "01" : undefined;
    if (slug && !(await getExerciseBySlug(userId, slug, true))) throw new AIConsentError("INVALID_INPUT");
    const sessions = await Session.find(
        {
            userId,
            status: { $in: performed },
            startedAt: { $gte: new Date(Date.now() - 32 * 86400000), $lte: new Date() },
        },
        "exercises startedAt localDate feedback cardio",
    )
        .sort({ startedAt: -1 })
        .limit(101)
        .lean();
    const recent = sessions
        .slice(0, 100)
        .filter((s) => !from || (s.localDate ?? getLocalDate(timezone, s.startedAt)) >= from);
    const exercises = recent.flatMap((s) => s.exercises);
    if (category === "strength") {
        const slugs = slug ? [slug] : [...new Set(exercises.map((e) => e.exerciseSlug))].slice(0, 6);
        const profiles = [];
        for (const exercise of slugs) {
            const summary = await getStrengthProfileSummary(userId, exercise, p);
            for (const item of summary.profiles.slice(0, 3)) {
                const { trend, sufficiency, trainingDays, records, recentDailyPeaks } = item;
                const metric =
                    trend.estimated1RM.absolute !== null
                        ? "estimated1RM"
                        : trend.weight.absolute !== null && trend.weight.absolute !== 0
                          ? "weight"
                          : trend.reps.absolute !== null || item.latest.reps !== null
                            ? "reps"
                            : "duration";
                profiles.push({
                    exercise,
                    mode: item.mode,
                    basis: item.basis,
                    side: item.side,
                    metric,
                    direction: trend[metric].direction,
                    sufficiency,
                    trainingDays,
                    records: Object.fromEntries(Object.entries(records).map(([k, r]) => [k, r.value])),
                    peaks: recentDailyPeaks
                        .slice(-5)
                        .map(({ date, kg, reps, seconds }) => ({ date, kg, reps, seconds })),
                });
            }
        }
        const matches = profiles.filter((x) =>
            id === "improving" ? x.direction === "up" : id === "declining" ? x.direction === "down" : true,
        );
        return {
            answer: !profiles.length
                ? "No comparable strength history."
                : matches.length
                  ? matches.map((x) => x.exercise + " (" + x.metric + ", " + x.direction + ")").join(", ")
                  : "No matching recent changes.",
            evidence: { profiles },
            limitations:
                "Lifetime records for selected or six recent exercises. Latest two daily peaks are not a plateau or a population ranking.",
        };
    }
    const days = new Set(recent.map((s) => s.localDate ?? getLocalDate(timezone, s.startedAt))).size;
    const sets = exercises.flatMap((e) => e.sets.filter(working));
    const weekly: Record<string, number> = {};
    for (const date of new Set(recent.map((s) => s.localDate ?? getLocalDate(timezone, s.startedAt)))) {
        const week = getWeekBounds(date).start;
        weekly[week] = (weekly[week] ?? 0) + 1;
    }
    const attendance = {
        weekly,
        days,
        sessions: recent.length,
        workingSets: sets.length,
        weeklyTarget: p.trainingDaysPerWeek,
        goals,
        cardioMinutes: recent.flatMap((s) => s.cardio).reduce((sum, c) => sum + c.durationMinutes, 0),
    };
    const limitations =
        "Up to 100 logged sessions, " +
        (from ? "since " + from : "last 32 days") +
        ". Missing logs do not establish inactivity.";
    const answer =
        (from ? "Since " + from + ", " : "In the last 32 days, ") +
        days +
        " training days and " +
        sets.length +
        " working sets. Weekly goal " +
        p.trainingDaysPerWeek +
        " days.";
    if (category === "progress")
        return {
            answer,
            evidence: attendance,
            limitations: limitations + " Attendance alone cannot establish fitness outcomes.",
        };
    const rpe = new Sample(),
        rir = new Sample(),
        rest = new Sample();
    for (const s of sets) {
        rpe.add(s.rpe);
        rir.add(s.rir);
        rest.add(s.actualRestSeconds);
    }
    const feedback = recent
        .slice(0, 7)
        .map(({ feedback: f }) => ({ fatigue: f?.fatigue, energy: f?.energy, difficulty: f?.difficulty }));
    const blocked = recent.slice(0, 3).some((s) => s.feedback?.discomfort?.some((d) => d.severity > 0));
    const effort = { ...attendance, rpe: rpe.mean, rir: rir.mean, restSeconds: rest.mean, feedback };
    if (category === "recovery")
        return {
            answer:
                answer +
                (rpe.mean === null
                    ? " No effort ratings recorded."
                    : " Mean recorded RPE " + rpe.mean + ".") +
                " These logs alone cannot determine readiness.",
            evidence: effort,
            blocked,
            limitations,
        };
    const plan = p.activeWorkoutPlanId
        ? await WorkoutProgram.findOne({ userId, _id: p.activeWorkoutPlanId }).lean()
        : null;
    const exposure = new Muscles();
    for (const session of recent)
        for (const e of session.exercises)
            exposure.add(e, session.localDate ?? getLocalDate(timezone, session.startedAt));
    const { groups, metadataSources } = await exposure.result(await context(userId, {}, "range", p));
    const muscles = Object.values(MuscleGroup).map((muscle) => {
        const g = groups.find((x) => x.name === muscle);
        return { muscle, primary: g?.primary ?? 0, secondary: g?.secondary ?? 0, days: g?.trainingDays ?? 0 };
    });
    const gaps = muscles.filter((m) => !m.days).map((m) => m.muscle);
    // Include light exposure in the candidate pool, even when some sets were logged.
    // This orders choices only. The model decides whether a change makes sense.
    const lower = new Set([
        MuscleGroup.QUADS,
        MuscleGroup.HAMSTRINGS,
        MuscleGroup.CALVES,
        MuscleGroup.GLUTES,
    ]);
    const lowerPeak = Math.max(...muscles.filter((g) => lower.has(g.muscle)).map((g) => g.primary));
    const priorities = [...muscles].sort(
        (a, b) =>
            (lowerPeak ? Number(lower.has(b.muscle)) - Number(lower.has(a.muscle)) : 0) ||
            a.primary - b.primary ||
            a.secondary - b.secondary,
    );
    const available = (await library(p)).filter((e) => e.difficulty !== "Advanced");
    const options = [
        ...new Set(
            priorities
                .filter((m) => m.primary === 0 || (lower.has(m.muscle) && m.primary < lowerPeak))
                .map(({ muscle }) => available.find((e) => e.primaryMuscles.includes(muscle)))
                .filter(Boolean),
        ),
    ].slice(0, 6);
    const planned =
        plan?.days?.flatMap((d) => d.exercises.map((e) => e.options[0]?.exerciseSlug).filter(Boolean)) ?? [];
    const metadata = await getExercisesBySlugs(userId, [...new Set(planned)], true);
    const program = plan?.days?.map((d) => ({
        groups: d.muscleGroups,
        slots: d.exercises.map((e) => {
            const movement = metadata.find((m) => m.slug === e.options[0]?.exerciseSlug);
            return {
                sets: e.sets,
                primary: movement?.primaryMuscles,
                secondary: movement?.secondaryMuscles,
                pattern: movement?.movementPattern,
            };
        }),
    }));
    const onboarding =
        category === "onboarding"
            ? {
                  experience: label(p.trainingExperience),
                  activity: label(p.activityLevel),
                  lifestyle: label(p.lifestyle),
                  preferredSplit: label(p.preferences.preferredSplit),
                  preference: label(p.trainingPreferences),
                  previous: p.previousStrengthEntries
                      ?.slice(0, 5)
                      .map(({ equipment, reps, weight, loadUnit }) => ({
                          equipment,
                          reps,
                          weight,
                          loadUnit,
                      })),
              }
            : undefined;
    return {
        answer: answer + (days ? " No logged exposure for " + (gaps.join(", ") || "none") + "." : ""),
        blocked,
        evidence: {
            ...effort,
            metadataSources,
            muscles,
            program,
            equipment: equipment(p),
            options,
            onboarding,
        },
        limitations:
            limitations +
            " Missing muscle metadata, overlap and goals matter. Unequal sets alone do not imply imbalance.",
    };
}
