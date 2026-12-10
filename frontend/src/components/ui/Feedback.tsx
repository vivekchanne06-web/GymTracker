export function LoadingState({ children }: { children: string }) {
    return <div role="status" className="loading-panel"><span>{children}</span>
        <i aria-hidden="true" /><i aria-hidden="true" /></div>;
}

export function EmptyState({ children }: { children: string }) {
    return <p className="empty-state">{children}</p>;
}
