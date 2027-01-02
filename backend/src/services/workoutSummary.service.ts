import { getWorkoutById } from "./workoutHistory.service.ts";
import { completed, duration, normalizeSet, Sample, formulaVersion } from "../utils/analytics.ts";
import { WorkoutStatus } from "../types/workoutSession.types.ts";

export const getWorkoutSummary = async (userId: string, sessionId: string) => {
    const session = await getWorkoutById(userId, sessionId);

    if (session.status !== WorkoutStatus.COMPLETED &&
        session.status !== WorkoutStatus.PARTIAL) {
        throw new Error("Workout is not completed");
    }

    let totalExercisesPerformed = 0;
    let totalCompletedSets = 0;
    const reps = new Sample();
    const volume = new Sample(), rest = new Sample(), work = new Sample();
    let workingSets=0, missingLoads=0;
    const execution = new Sample();

    // Calculate exercise statistics
    for (const exercise of session.exercises) {

        const completedSets = exercise.sets.filter(
            completed
        );

        if (completedSets.length > 0) {
            totalExercisesPerformed++;
        }

        for (const set of completedSets) {
            const totals = normalizeSet(exercise,set);
            rest.add(set.actualRestSeconds);
            if (totals.working) { workingSets++; work.add(totals.volumeKgReps); }
            if (totals.volumeStatus==="missing") missingLoads++;
            totalCompletedSets++;
            reps.add(totals.reps);
            volume.add(totals.volumeKgReps);
            execution.add(totals.seconds);
        }
    }

    // Calculate total cardio duration
    const totalCardioMinutes = session.cardio.reduce(
        (total, cardio) => total + cardio.durationMinutes,
        0
    );

    // Calculate recorded cardio distance
    const distance = new Sample();
    for (const entry of session.cardio) distance.add(entry.distance);
    const totalCardioDistance = distance.total;
    const time = duration(session);
    const seconds = time.unpausedSeconds ?? time.elapsedSeconds;
    const workoutDurationMinutes = seconds === null ? null : Math.round(seconds / 60);

    return {
        formulaVersion, time, workingSets, workingVolume:work.total, missingLoads,
        actualRestSeconds:rest.total, averageRestSeconds:rest.mean,
        sessionId: session._id,
        split: session.split,
        day: session.day,
        status: session.status,

        startedAt: session.startedAt,
        completedAt: session.completedAt,

        workoutDurationMinutes,

        totalExercises: session.exercises.length,
        totalExercisesPerformed,

        totalSkippedExercises: session.exercises.filter(
            exercise => exercise.skipped
        ).length,

        totalCompletedSets,
        totalReps:reps.total,
        totalVolume:volume.total,
        totalExerciseDurationSeconds:execution.total,

        totalCardioSegments: session.cardio.length,
        totalCardioMinutes,
        totalCardioDistance,

        notes: session.notes
    };
};
