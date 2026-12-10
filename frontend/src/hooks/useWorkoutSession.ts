import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import * as workoutService from "../services/workoutSession.service";

import {
    getErrorMessage,
    getErrorStatus
} from "../utils/apiError";

import {
    WorkoutStatus
} from "../types/workoutSession.types";

import type {
    IWorkoutSession,
    SkipWorkoutInput,
    FinishWorkoutInput,
    AddExerciseInput,
    ReplaceExerciseInput,
    ReorderExercisesInput,
    UpdateWorkoutSetInput,
    AddCardioInput,
    UpdateCardioInput
} from "../types/workoutSession.types";


export const useWorkoutSession = () => {

    // ==========================================
    // STATE
    // ==========================================

    const [session, setSession] =
        useState<IWorkoutSession | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [mutating, setMutating] =
        useState(false);

    const [error, setError] =
        useState<string | null>(null);

    const [needsRefresh, setNeedsRefresh] =
        useState(true);


    // ==========================================
    // REFERENCES
    // ==========================================

    const requestLock = useRef(true);

    const sessionRef =
        useRef<IWorkoutSession | null>(null);

    const synchronizedRef = useRef(false);


    // ==========================================
    // SYNCHRONIZE ACTIVE SESSION
    // ==========================================

    const applySession = useCallback((
        updatedSession: IWorkoutSession | null
    ) => {

        const activeSession =
            updatedSession?.status === WorkoutStatus.IN_PROGRESS
                ? updatedSession
                : null;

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

                const data =
                    await workoutService.getActiveWorkout();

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

            const data =
                await workoutService.getActiveWorkout();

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
        operation: () => Promise<IWorkoutSession>
    ): Promise<IWorkoutSession | null> => {

        // Prevent overlapping requests
        if (requestLock.current) {
            return null;
        }

        // Prevent updates using unsynchronized data
        if (!synchronizedRef.current) {

            setError(
                "Refresh your workout before making changes."
            );

            return null;
        }

        requestLock.current = true;

        setMutating(true);
        setError(null);

        try {

            const updatedSession = await operation();

            applySession(updatedSession);

            return updatedSession;

        } catch (error) {

            const message = getErrorMessage(error);

            const status = getErrorStatus(error);

            setError(message);


            // Recover from conflicts or uncertain server state
            if (
                status === 409 ||
                status === undefined ||
                status >= 500
            ) {

                synchronizedRef.current = false;

                setNeedsRefresh(true);

                try {

                    const latestSession =
                        await workoutService.getActiveWorkout();

                    applySession(latestSession);

                } catch {

                    setError(
                        `${message} Unable to refresh workout. Please refresh manually.`
                    );

                }

            }

            return null;

        } finally {

            requestLock.current = false;

            setMutating(false);

        }

    };


    // ==========================================
    // ACTIVE SESSION MUTATION HANDLER
    // ==========================================

    const mutateActiveSession = (
        operation: (
            sessionId: string
        ) => Promise<IWorkoutSession>
    ): Promise<IWorkoutSession | null> => {

        if (requestLock.current) {
            return Promise.resolve(null);
        }

        const activeSession = sessionRef.current;

        if (!activeSession) {

            setError("No active workout found.");

            return Promise.resolve(null);

        }

        return runMutation(() =>
            operation(activeSession._id)
        );

    };


    // ==========================================
    // WORKOUT LIFECYCLE
    // ==========================================

    const startWorkout = () => {

        return runMutation(
            workoutService.startWorkout
        );

    };


    const skipTodayWorkout = (
        data: SkipWorkoutInput = {}
    ) => {

        return runMutation(() =>
            workoutService.skipTodayWorkout(data)
        );

    };


    const cancelWorkout = () => {

        return mutateActiveSession(
            workoutService.cancelWorkout
        );

    };


    const finishWorkout = (
        data: FinishWorkoutInput = {}
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.finishWorkout(
                sessionId,
                data
            )
        );

    };


    // ==========================================
    // EXERCISE MANAGEMENT
    // ==========================================

    const addExercise = (
        data: AddExerciseInput
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.addExercise(
                sessionId,
                data
            )
        );

    };


    const reorderExercises = (
        data: ReorderExercisesInput
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.reorderExercises(
                sessionId,
                data
            )
        );

    };


    const replaceExercise = (
        exerciseIndex: number,
        data: ReplaceExerciseInput
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.replaceExercise(
                sessionId,
                exerciseIndex,
                data
            )
        );

    };


    const skipExercise = (
        exerciseIndex: number
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.skipExercise(
                sessionId,
                exerciseIndex
            )
        );

    };


    const unskipExercise = (
        exerciseIndex: number
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.unskipExercise(
                sessionId,
                exerciseIndex
            )
        );

    };


    const removeExercise = (
        exerciseIndex: number
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.removeExercise(
                sessionId,
                exerciseIndex
            )
        );

    };


    // ==========================================
    // WORKOUT SET MANAGEMENT
    // ==========================================

    const addWorkoutSet = (
        exerciseIndex: number
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.addWorkoutSet(
                sessionId,
                exerciseIndex
            )
        );

    };


    const updateWorkoutSet = (
        exerciseIndex: number,
        setNumber: number,
        data: UpdateWorkoutSetInput
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.updateWorkoutSet(
                sessionId,
                exerciseIndex,
                setNumber,
                data
            )
        );

    };


    const removeWorkoutSet = (
        exerciseIndex: number,
        setNumber: number
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.removeWorkoutSet(
                sessionId,
                exerciseIndex,
                setNumber
            )
        );

    };


    // ==========================================
    // CARDIO MANAGEMENT
    // ==========================================

    const addCardio = (
        data: AddCardioInput
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.addCardio(
                sessionId,
                data
            )
        );

    };


    const updateCardio = (
        cardioIndex: number,
        data: UpdateCardioInput
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.updateCardio(
                sessionId,
                cardioIndex,
                data
            )
        );

    };


    const removeCardio = (
        cardioIndex: number
    ) => {

        return mutateActiveSession(sessionId =>
            workoutService.removeCardio(
                sessionId,
                cardioIndex
            )
        );

    };


    // ==========================================
    // RETURN
    // ==========================================

    return {

        session,
        loading,
        mutating,
        error,
        needsRefresh,

        busy: loading || mutating,

        refresh,

        // Workout lifecycle
        startWorkout,
        skipTodayWorkout,
        cancelWorkout,
        finishWorkout,

        // Exercise management
        addExercise,
        reorderExercises,
        replaceExercise,
        skipExercise,
        unskipExercise,
        removeExercise,

        // Set management
        addWorkoutSet,
        updateWorkoutSet,
        removeWorkoutSet,

        // Cardio management
        addCardio,
        updateCardio,
        removeCardio

    };

};