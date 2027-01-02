import { readDraft, saveDraft } from "../offline/store";
import { useEffect, useState } from "react";

import { restoreTimer, type RestTimerState } from "../utils/timer";

export const useRestTimer = (
    sessionId: string,
    initialSeconds = 60,
    recovered?: { endsAt: string; plannedRestSeconds: number },
) => {
    const key = "gymtracker-rest-" + sessionId;
    const [timer, setTimer] = useState<RestTimerState>(() => {
        try {
            return restoreTimer(
                readDraft(key) ??
                    (recovered
                        ? JSON.stringify({
                              durationSeconds: recovered.plannedRestSeconds,
                              deadline: Date.parse(recovered.endsAt),
                          })
                        : null),
                initialSeconds,
                Date.now(),
            );
        } catch {
            return restoreTimer(null, initialSeconds, Date.now());
        }
    });
    const [meta, mark] = useState<{ owner?: string; autoPaused?: boolean; active: boolean }>(() => {
        try {
            const saved = JSON.parse(readDraft(key) ?? "null");
            return {
                active: saved?.active ?? !!(saved?.deadline || saved?.remainingMs || recovered),
                owner: saved?.owner,
                autoPaused: saved?.autoPaused,
            };
        } catch {
            return { active: false };
        }
    });
    // A running timer needs only its deadline on disk.
    const pausedMs = timer.deadline === null ? timer.remainingMs : null;
    useEffect(() => {
        try {
            const value = JSON.stringify({
                ...meta,
                durationSeconds: timer.durationSeconds,
                deadline: timer.deadline,
                remainingMs: pausedMs,
            });
            saveDraft(sessionId, key, value);
            sessionStorage.setItem(key, value);
        } catch {
            /* Timer still works without storage. */
        }
    }, [meta, sessionId, key, timer.deadline, timer.durationSeconds, pausedMs]);

    // ==================== COUNTDOWN ====================

    const deadline = timer.deadline;

    useEffect(() => {
        if (deadline === null) {
            return;
        }

        const interval = window.setInterval(() => {
            const remainingMs = Math.max(0, deadline - Date.now());

            setTimer((previous) => {
                if (previous.deadline !== deadline) {
                    return previous;
                }

                if (Math.ceil(previous.remainingMs / 1000) === Math.ceil(remainingMs / 1000)) return previous;
                return {
                    ...previous,
                    remainingMs,
                    deadline: remainingMs === 0 ? null : deadline,
                };
            });
        }, 250);

        return () => window.clearInterval(interval);
    }, [deadline]);

    // ==================== START ====================

    const start = (seconds = timer.durationSeconds, owner?: string) => {
        if (!Number.isInteger(seconds) || seconds <= 0) {
            return;
        }

        mark({ active: true, owner });
        setTimer({
            durationSeconds: seconds,
            remainingMs: seconds * 1000,
            deadline: Date.now() + seconds * 1000,
        });
    };

    // ==================== PAUSE ====================

    const pause = (autoPaused = false) => {
        mark((m) => ({ ...m, autoPaused }));
        const now = Date.now();

        setTimer((previous) => {
            if (previous.deadline === null) {
                return previous;
            }

            return {
                ...previous,
                remainingMs: Math.max(0, previous.deadline - now),
                deadline: null,
            };
        });
    };

    // ==================== RESUME ====================

    const resume = () => {
        mark((m) => ({ ...m, autoPaused: false }));
        const now = Date.now();

        setTimer((previous) => {
            if (previous.deadline !== null || previous.remainingMs <= 0) {
                return previous;
            }

            return {
                ...previous,
                deadline: now + previous.remainingMs,
            };
        });
    };

    // ==================== RESET ====================

    const reset = () => {
        mark({ active: false });
        setTimer((previous) => ({
            ...previous,
            remainingMs: previous.durationSeconds * 1000,
            deadline: null,
        }));
    };

    // ==================== ADJUST TIME ====================

    const adjustTime = (seconds: number) => {
        if (!Number.isInteger(seconds)) {
            return;
        }

        const now = Date.now();

        setTimer((previous) => {
            const currentMs =
                previous.deadline !== null ? Math.max(0, previous.deadline - now) : previous.remainingMs;

            const remainingMs = Math.max(0, currentMs + seconds * 1000);

            return {
                ...previous,

                remainingMs,

                deadline: previous.deadline !== null && remainingMs > 0 ? now + remainingMs : null,
            };
        });
    };

    // ==================== DERIVED STATE ====================

    const remainingSeconds = Math.ceil(timer.remainingMs / 1000);

    const isRunning = timer.deadline !== null;

    const isFinished = remainingSeconds === 0;

    const progress = Math.min(
        100,
        Math.max(0, (1 - timer.remainingMs / (timer.durationSeconds * 1000)) * 100),
    );

    // ==================== RETURN ====================

    return {
        durationSeconds: timer.durationSeconds,
        remainingSeconds,

        ...meta,
        isRunning,
        isFinished,
        progress,

        start,
        pause,
        resume,
        reset,
        adjustTime,
    };
};
