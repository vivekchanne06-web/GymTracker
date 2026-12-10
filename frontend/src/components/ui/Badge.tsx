import type { ReactNode } from "react";

export default function Badge({children}: {children: ReactNode}) {
    return <span className="journal-badge">{children}</span>;
}
