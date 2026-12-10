export interface RestTimerState {
    durationSeconds: number;
    remainingMs: number;
    deadline: number | null;
}

export function restoreTimer(raw: string | null, initialSeconds: number, now: number): RestTimerState {
    const fresh = {durationSeconds: initialSeconds, remainingMs: initialSeconds * 1000, deadline: null};
    if (!raw) return fresh;
    try {
        const saved = JSON.parse(raw);
        if (!Number.isInteger(saved.durationSeconds) || saved.durationSeconds <= 0) return fresh;
        if (saved.deadline !== null && !Number.isFinite(saved.deadline)) return fresh;
        if (saved.deadline === null && !Number.isFinite(saved.remainingMs)) return fresh;
        const remainingMs = Math.max(0, saved.deadline === null ? saved.remainingMs : saved.deadline - now);
        return {durationSeconds: saved.durationSeconds, remainingMs, deadline: remainingMs ? saved.deadline : null};
    } catch { return fresh; }
}
