import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Pause, Play, Ellipsis, Timer } from "lucide-react";
import { useRestTimer } from "../../hooks/useRestTimer";
import type { IWorkoutSession } from "../../types/workoutSession.types";
import { formatTimer } from "../../utils/format";
import { notify } from "../../utils/notify";
import Sheet from "../ui/Sheet";

export type RestControl = {
    start: (seconds: number, owner?: string) => void;
    stop: (owner?: string) => void;
};
export default function RestTimer({
    session,
    ref,
    vibrate,
}: {
    session: IWorkoutSession;
    ref: Ref<RestControl>;
    vibrate: boolean;
}) {
    const t = useRestTimer(session._id, 60, session.restTimer);
    const [more, show] = useState(false);
    const paused = !!session.pausedAt;
    useImperativeHandle(ref, () => ({
        start(seconds, owner) {
            show(false);
            t.start(seconds, owner);
        },
        stop(owner) {
            if (!owner || owner === t.owner) t.reset();
        },
    }));
    useEffect(() => {
        if (paused && t.isRunning) t.pause(true);
        if (!paused && t.autoPaused) t.resume();
        if (t.active && t.isFinished) {
            notify("Rest complete");
            if (vibrate) navigator.vibrate?.(150);
            t.reset();
        }
    }, [t, paused, vibrate]);
    if (!t.active) return null;
    return (
        <div className="aw-rest" data-running={t.isRunning || undefined}>
            <Timer size={18} />
            <strong role="timer" aria-label="Rest remaining">
                {formatTimer(t.remainingSeconds)}
            </strong>
            <button
                disabled={paused}
                aria-label={t.isRunning ? "Pause rest" : "Resume rest"}
                onClick={() => (t.isRunning ? t.pause() : t.resume())}
            >
                {t.isRunning ? <Pause /> : <Play />}
            </button>
            <button onClick={() => t.adjustTime(15)}>+15s</button>
            <button onClick={t.reset}>Skip</button>
            <button aria-label="Rest options" onClick={() => show(true)}>
                <Ellipsis />
            </button>
            {more && (
                <Sheet title="Rest timer" onClose={() => show(false)}>
                    <div className="aw-line">
                        <button
                            onClick={() => {
                                t.adjustTime(-15);
                                show(false);
                            }}
                        >
                            −15s
                        </button>
                        <button
                            onClick={() => {
                                t.start(t.durationSeconds, t.owner);
                                show(false);
                            }}
                        >
                            Restart
                        </button>
                    </div>
                    {[30, 60, 90, 120, 180].map((n) => (
                        <button
                            key={n}
                            onClick={() => {
                                t.start(n, t.owner);
                                show(false);
                            }}
                        >
                            {formatTimer(n)}
                        </button>
                    ))}
                    <button onClick={() => show(false)}>Close</button>
                </Sheet>
            )}
        </div>
    );
}
