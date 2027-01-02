import { useLayoutEffect, useState, useRef } from "react";
import { readDraft, saveDraft } from "../offline/store";
import { extraExerciseDraftKey, workoutDraftKey, readWorkoutDraft } from "../utils/workoutDraft";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
function baseline(f: Field) {
    return f instanceof HTMLSelectElement
        ? (Array.from(f.options).find((o) => o.defaultSelected)?.value ?? f.options[0]?.value)
        : f.defaultValue;
}
// Only mounted controls need hydration. Keep collapsed rows and closed sheets in the journal.
function createDraft(sessionId: string, revision: number) {
    let fields = new Map<string, string>();
    try {
        fields = readWorkoutDraft(readDraft(workoutDraftKey), sessionId, revision);
    } catch {
        /* storage unavailable */
    }
    let dirty = false,
        closed = false,
        timeout = 0;
    function flush() {
        clearTimeout(timeout);
        if (!dirty || closed) return;
        dirty = false;
        const value = fields.size ? JSON.stringify({ sessionId, revision, fields: [...fields] }) : null;
        saveDraft(sessionId, workoutDraftKey, value, revision);
        try {
            if (value) sessionStorage.setItem(workoutDraftKey, value);
            else sessionStorage.removeItem(workoutDraftKey);
        } catch {
            /* journal remains authoritative */
        }
    }
    function schedule() {
        dirty = true;
        clearTimeout(timeout);
        timeout = window.setTimeout(flush, 100);
    }
    function set(key: string, value?: string) {
        if (value === undefined) fields.delete(key);
        else fields.set(key, value);
        schedule();
    }
    function clear(scope: string) {
        for (const key of fields.keys()) if (key.startsWith(scope + "/")) fields.delete(key);
        schedule();
    }
    function discard() {
        closed = true;
        clearTimeout(timeout);
        for (const key of [workoutDraftKey, extraExerciseDraftKey]) {
            saveDraft(sessionId, key, null);
            try {
                sessionStorage.removeItem(key);
            } catch {
                /* unavailable */
            }
        }
    }
    function update(event: Event) {
        const f = event.target;
        if (
            !(
                f instanceof HTMLInputElement ||
                f instanceof HTMLSelectElement ||
                f instanceof HTMLTextAreaElement
            ) ||
            !f.name
        )
            return;
        const scope = f.closest<HTMLElement>("[data-draft]")?.dataset.draft;
        if (scope) set(scope + "/" + f.name, f.value === baseline(f) ? undefined : f.value);
    }
    function hydrate(root: HTMLElement, next: number) {
        if (revision !== next) {
            revision = next;
            if (fields.size) dirty = true;
        }
        root.querySelectorAll<Field>("[data-draft] :is(input,select,textarea)[name]").forEach((f) => {
            const v = fields.get(f.closest<HTMLElement>("[data-draft]")!.dataset.draft + "/" + f.name);
            if (v !== undefined && f.value !== v) f.value = v;
        });
        flush();
    }
    return { fields, set, clear, discard, flush, update, hydrate };
}
export type Draft = ReturnType<typeof createDraft>;
export function useWorkoutDraft(id: string, revision: number) {
    const root = useRef<HTMLDivElement>(null);
    const [draft] = useState(() => createDraft(id, revision));
    useLayoutEffect(() => {
        if (root.current) draft.hydrate(root.current, revision);
    });
    useLayoutEffect(() => {
        const page = root.current!;
        page.addEventListener("input", draft.update);
        page.addEventListener("change", draft.update);
        page.addEventListener("focusout", draft.flush);
        window.addEventListener("pagehide", draft.flush);
        document.addEventListener("visibilitychange", draft.flush);
        return () => {
            page.removeEventListener("input", draft.update);
            page.removeEventListener("change", draft.update);
            page.removeEventListener("focusout", draft.flush);
            window.removeEventListener("pagehide", draft.flush);
            document.removeEventListener("visibilitychange", draft.flush);
            draft.flush();
        };
    }, [draft]);
    return { root, draft };
}
