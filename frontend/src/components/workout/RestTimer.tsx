import type { useRestTimer } from "../../hooks/useRestTimer";

import { formatTimer } from "../../utils/format";

interface RestTimerProps {
    timer: ReturnType<typeof useRestTimer>;
}

export default function RestTimer({ timer }: RestTimerProps) {
    return (
        <section data-running={timer.isRunning || undefined} className="timer-card rounded-card bg-surface">
            <div className="timer-line">
                <div>
                    <h2>Rest timer</h2>
                    <strong>{formatTimer(timer.remainingSeconds)}</strong>
                </div>
                <button onClick={timer.isRunning ? timer.pause : timer.resume} disabled={timer.isFinished}>
                    {timer.isRunning ? "Pause" : "Resume"}
                </button>
            </div>
            {timer.isRunning && (
                <button onClick={() => timer.adjustTime(-timer.remainingSeconds)}>Skip rest</button>
            )}
            <progress aria-label="Rest elapsed" value={timer.progress} max={100} className="w-full" />
            {timer.isFinished && <p role="status">Rest complete. Ready for the next set.</p>}
            <details>
                <summary>Adjust timer</summary>
                <div className="flex flex-wrap gap-2">
                    <button onClick={timer.reset}>Reset</button>
                    <button onClick={() => timer.adjustTime(-15)}>−15s</button>
                    <button onClick={() => timer.adjustTime(15)}>+15s</button>
                    {[30, 60, 90, 120, 180].map((seconds) => (
                        <button key={seconds} onClick={() => timer.start(seconds)}>
                            {formatTimer(seconds)}
                        </button>
                    ))}
                </div>
            </details>
        </section>
    );
}
