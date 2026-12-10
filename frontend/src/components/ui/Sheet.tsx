import { useEffect, useId, useRef, type ReactNode } from "react";

export default function Sheet({ title, children, onClose }: {
    title: string; children: ReactNode; onClose: () => void;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return <dialog ref={ref} aria-labelledby={id} className="action-sheet glass"
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => { if (event.target === ref.current) {
            const bounds = ref.current.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right ||
                event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
        } }}>
        <h2 id={id}>{title}</h2>
        {children}
    </dialog>;
}
