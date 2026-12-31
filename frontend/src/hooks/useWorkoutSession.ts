import { request } from "../api/client";
import { onlineOnly, journal, owner } from "../offline/store";
import { edit, recover } from "../offline/workout";
import { sync } from "../offline/sync";
import { useCallback, useEffect, useRef, useState } from "react";

import * as workoutService from "../services/workoutSession.service";

import { getErrorMessage, getErrorStatus } from "../utils/apiError";

import { WorkoutStatus } from "../types/workoutSession.types";

import type {
    IWorkoutSession,
    SkipWorkoutInput,
    FinishWorkoutInput,
    AddExerciseInput,
    ReplaceExerciseInput,
    ReorderExercisesInput,
    UpdateWorkoutSetInput,
    AddCardioInput,
    UpdateCardioInput,
} from "../types/workoutSession.types";

export const useWorkoutSession = () => {
    // ==========================================
    // STATE
    // ==========================================

    const [session, setSession] = useState<IWorkoutSession | null>(null);

    const [loading, setLoading] = useState(true);

    const [mutating, setMutating] = useState(false);

    const [error, setError] = useState<string | null>(null);

    const [needsRefresh, setNeedsRefresh] = useState(true);

    // ==========================================
    // REFERENCES
    // ==========================================

    const requestLock = useRef(true);

    const sessionRef = useRef<IWorkoutSession | null>(null);

    const synchronizedRef = useRef(false);

    // ==========================================
    // SYNCHRONIZE ACTIVE SESSION
    // ==========================================

    const applySession = useCallback((updatedSession: IWorkoutSession | null) => {
        const activeSession = updatedSession?.status === WorkoutStatus.IN_PROGRESS ? updatedSession : null;

        sessionRef.current = activeSession;

        setSession(activeSession);

        synchronizedRef.current = true;

        setNeedsRefresh(false);
    }, []);

    // ==========================================
    // INITIAL FETCH
    // ==========================================

    useEffect(() => {
        let ignore = false;

        const fetchSession = async () => {
            try {
                const data = await recover(workoutService.getActiveWorkout);

                if (!ignore) {
                    applySession(data);
                    setError(null);
                }
            } catch (error) {
                if (!ignore) {
                    setError(getErrorMessage(error));
                    setNeedsRefresh(true);
                }
            } finally {
                if (!ignore) {
                    requestLock.current = false;

                    setLoading(false);
                }
            }
        };

        void fetchSession();

        return () => {
            ignore = true;
        };
    }, [applySession]);

    // ==========================================
    // Sync may attach a recommendation to a device-started session. Merge only
    // this link so an acknowledgement never overwrites more recent local edits.
    useEffect(() => {
        if (onlineOnly || !session || session.aiRecommendationLink) return;
        const id = session._id;
        let live = true;
        const linked = async () => {
            const active = await journal(owner, (j) => j.active).catch(() => null);
            const current = sessionRef.current;
            if (
                !live ||
                !current ||
                current._id !== id ||
                active?._id !== id ||
                !active.aiRecommendationLink ||
                current.aiRecommendationLink
            )
                return;
            const next = { ...current, aiRecommendationLink: active.aiRecommendationLink };
            sessionRef.current = next;
            setSession(next);
        };
        window.addEventListener("workout-targets-linked", linked);
        return () => {
            live = false;
            window.removeEventListener("workout-targets-linked", linked);
        };
    }, [session]);

    // REFRESH SESSION
    // ==========================================

    const refresh = async (): Promise<boolean> => {
        if (requestLock.current) {
            return false;
        }

        requestLock.current = true;

        setLoading(true);
        setError(null);

        try {
            const data = await recover(workoutService.getActiveWorkout);

            applySession(data);

            return true;
        } catch (error) {
            synchronizedRef.current = false;

            setNeedsRefresh(true);
            setError(getErrorMessage(error));

            return false;
        } finally {
            requestLock.current = false;

            setLoading(false);
        }
    };

    // ==========================================
    // CENTRALIZED MUTATION HANDLER
    // ==========================================

    const runMutation = async (
        operation: () => Promise<IWorkoutSession>,
    ): Promise<IWorkoutSession | null> => {
        // Prevent overlapping requests
        if (requestLock.current) {
            return null;
        }

        // Prevent updates using unsynchronized data
        if (!synchronizedRef.current) {
            setError("Refresh your workout before making changes.");

            return null;
        }

        requestLock.current = true;

        setMutating(true);
        setError(null);

        try {
            const updatedSession = await operation();

            applySession(updatedSession);
            sync();

            return updatedSession;
        } catch (error) {
            const message = getErrorMessage(error);

            const status = getErrorStatus(error);

            setError(message);

            // Recover from conflicts or uncertain server state
            if (status === 409 || (status === undefined && onlineOnly) || (status != null && status >= 500)) {
                synchronizedRef.current = false;

                setNeedsRefresh(true);

                try {
                    const latestSession = await recover(workoutService.getActiveWorkout);

                    applySession(latestSession);
                    // Uncontrolled inputs must never be silently rebound to a newer revision.
                    synchronizedRef.current = false;
                    setNeedsRefresh(true);
                    setError(message + " Review the latest workout before editing again.");
                } catch {
                    setError(`${message} Unable to refresh workout. Please refresh manually.`);
                }
            }

            return null;
        } finally {
            requestLock.current = false;

            setMutating(false);
        }
    };

    // ==========================================

    const change = (suffix: string, data: object = {}, method = "PATCH") => {
        const current = sessionRef.current;
        if (!current || current.__v == null) {
            setError("Refresh before editing.");
            return Promise.resolve(null);
        }
        return runMutation(async () =>
            onlineOnly
                ? (
                      await request<IWorkoutSession>("/workouts/" + current._id + "/" + suffix, method, {
                          ...data,
                          version: current.__v,
                      })
                  ).data
                : edit(current, suffix, data, method),
        );
    };
    return {
        session,
        loading,
        mutating,
        error,
        needsRefresh,
        busy: loading || mutating,
        refresh,
        change,
        startWorkout: () => runMutation(workoutService.startWorkout),
        skipTodayWorkout: (d: SkipWorkoutInput = {}) => runMutation(() => workoutService.skipTodayWorkout(d)),
        cancelWorkout: () => change("cancel"),
        finishWorkout: (d: FinishWorkoutInput = {}) => change("finish", d),
        addExercise: (d: AddExerciseInput) => change("exercises", d, "POST"),
        reorderExercises: (d: ReorderExercisesInput) => change("exercises/reorder", d),
        replaceExercise: (i: number, d: ReplaceExerciseInput) => change("exercises/" + i + "/replace", d),
        skipExercise: (i: number) => change("exercises/" + i + "/skip"),
        unskipExercise: (i: number) => change("exercises/" + i + "/unskip"),
        removeExercise: (i: number) => change("exercises/" + i, {}, "DELETE"),
        addWorkoutSet: (i: number) => change("exercises/" + i + "/sets", {}, "POST"),
        updateWorkoutSet: (i: number, n: number, d: UpdateWorkoutSetInput) =>
            change("exercises/" + i + "/sets/" + n, d),
        removeWorkoutSet: (i: number, n: number) => change("exercises/" + i + "/sets/" + n, {}, "DELETE"),
        addCardio: (d: AddCardioInput) => change("cardio", d, "POST"),
        updateCardio: (i: number, d: UpdateCardioInput) => change("cardio/" + i, d),
        removeCardio: (i: number) => change("cardio/" + i, {}, "DELETE"),
    };
};
