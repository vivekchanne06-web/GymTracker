export const workoutDraftKey = "gymtracker-active-draft";

export function readWorkoutDraft(raw: string | null, sessionId: string, revision: number): Map<string, string> {
    try {
        const draft = JSON.parse(raw ?? "null");
        if (draft?.sessionId === sessionId && draft.revision === revision && Array.isArray(draft.fields)) {
            return new Map(draft.fields.filter((pair: unknown) => Array.isArray(pair) &&
                pair.length === 2 && pair.every(value => typeof value === "string")));
        }
    } catch { /* Ignore incomplete or obsolete drafts. */ }
    return new Map();
}
