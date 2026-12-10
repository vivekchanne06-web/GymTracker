type Confirmation = { title: string; resolve: (accepted: boolean) => void };
export const confirmEvent = "gymtracker:confirm";

export function confirmAction(title: string) {
    return new Promise<boolean>(resolve => {
        window.dispatchEvent(new CustomEvent<Confirmation>(confirmEvent, {detail: { title, resolve }}));
    });
}
export type { Confirmation };
