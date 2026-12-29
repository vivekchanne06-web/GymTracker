import { readDraft, saveDraft } from "../offline/store";
import { useLayoutEffect, useRef } from "react";
import { extraExerciseDraftKey, readWorkoutDraft, workoutDraftKey } from "../utils/workoutDraft";

type DraftField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// Forms stay uncontrolled so logging a rep does not re-render the workout.
export function useWorkoutDraft(sessionId: string, revision: number) {
    const root = useRef<HTMLDivElement>(null);
    const firstRender = useRef(true);
    const discarded = useRef(false);
    useLayoutEffect(() => {
        const page = root.current;
        if (!page) return;
        function fields() {
            return Array.from(page!.querySelectorAll<DraftField>(
                "[data-draft] :is(input,select,textarea)[name]"
            ));
        }
        function key(field: DraftField) {
            return field.closest<HTMLElement>("[data-draft]")!.dataset.draft + "/" + field.name;
        }
        if (firstRender.current) {
            firstRender.current = false;
            try {
                const saved = readWorkoutDraft(readDraft(workoutDraftKey), sessionId, revision);
                for (const field of fields()) {
                    const value = saved.get(key(field));
                    if (value !== undefined) field.value = value;
                }
            } catch { /* Storage may be disabled. */ }
        }
        function save() {
            if (discarded.current) return;
            const changes: [string, string][] = [];
            for (const field of fields()) {
                const baseline = field instanceof HTMLSelectElement
                    ? Array.from(field.options).find(option => option.defaultSelected)?.value ?? field.options[0]?.value
                    : field.defaultValue;
                if (field.value !== baseline) changes.push([key(field), field.value]);
            }
            saveDraft(sessionId,workoutDraftKey,changes.length ? JSON.stringify({sessionId,revision,fields:changes}) : null,revision);
            try {
                if (changes.length) sessionStorage.setItem(workoutDraftKey, JSON.stringify({sessionId, revision, fields:changes}));
                else sessionStorage.removeItem(workoutDraftKey);
            } catch { /* Logging still works without browser storage. */ }
        }
        save();
        page.addEventListener("input", save);
        page.addEventListener("change", save);
        // Native reset fires before controls have returned to their defaults.
        const afterReset = () => queueMicrotask(save);
        page.addEventListener("reset", afterReset);
        return () => {
            page.removeEventListener("input", save);
            page.removeEventListener("change", save);
            page.removeEventListener("reset", afterReset);
        };
    }, [sessionId, revision]);
    function discard() {
        discarded.current = true;
        saveDraft(sessionId,workoutDraftKey,null);
        saveDraft(sessionId,extraExerciseDraftKey,null);
        try {
            sessionStorage.removeItem(workoutDraftKey);
            sessionStorage.removeItem(extraExerciseDraftKey);
        } catch { /* Storage unavailable. */ }
    }
    return {root, discard};
}
