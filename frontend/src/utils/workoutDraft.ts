export const extraExerciseDraftKey = "gymtracker-extra-exercise";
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

export function readExtraExercise(raw: string | null, sessionId: string) {
    try {
        const item = JSON.parse(raw ?? "null");
        if (item?.sessionId === sessionId && typeof item.selectedSlug === "string" &&
            Number.isInteger(item.sets) && typeof item.perSide === "boolean") {
            return { selectedSlug: item.selectedSlug as string, sets: item.sets as number, perSide: item.perSide as boolean };
        }
    } catch { /* Storage may contain an older format. */ }
    return {selectedSlug:"", sets:3, perSide:false};
}
