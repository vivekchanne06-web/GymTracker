import type { ReactNode } from "react";
export function State({
    query,
    children,
}: {
    query: { loading?: boolean; busy?: boolean; error?: string; reload?: () => void };
    children?: ReactNode;
}) {
    if (query.error)
        return (
            <div role="alert">
                {query.error}{" "}
                {query.reload && (
                    <button type="button" onClick={query.reload}>
                        Try again
                    </button>
                )}
            </div>
        );
    if (query.loading || query.busy)
        return (
            <p className="loading13" role="status">
                {query.loading ? "Loading…" : "Working…"}
            </p>
        );
    return children;
}
export function Buddy({ celebrate = false }: { celebrate?: boolean }) {
    return (
        <svg width="76" height="76" viewBox="0 0 80 80" aria-hidden="true">
            <g fill="var(--blue)" stroke="var(--blue)" strokeWidth="7" strokeLinecap="round">
                <path d={celebrate ? "M6 23L18 39M62 39L74 23" : "M6 48L18 37M62 38L73 30"} />
                <path d="M30 60v10m20-10v10" />
                <rect x="17" y="14" width="46" height="46" rx="17" />
            </g>
            <path
                stroke="white"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
                d="M30 31v4m20-4v4M34 44q6 7 12 0"
            />
        </svg>
    );
}
export function Choice({
    name,
    label,
    values,
    value,
    optional = false,
}: {
    name: string;
    label: string;
    values: string[];
    value?: string;
    optional?: boolean;
}) {
    return (
        <label>
            {label}
            <select name={name} defaultValue={value}>
                {optional && <option value="">Any</option>}
                {values.map((v) => (
                    <option key={v}>{v}</option>
                ))}
            </select>
        </label>
    );
}
export function Facts({ value }: { value: unknown }) {
    if (value == null) return null;
    if (typeof value !== "object")
        return <span>{typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}</span>;
    return (
        <dl className="facts">
            {Object.entries(value)
                .filter(
                    ([k, v]) =>
                        v != null &&
                        !/^(id|_id|userId|__v|usage|latencyMs)$/.test(k) &&
                        (!Array.isArray(v) || v.length),
                )
                .map(([k, v]) => (
                    <div key={k}>
                        <dt>
                            {/^\d+$/.test(k)
                                ? ""
                                : k
                                      .replace("estimated1RMKg", "Estimated one-rep max (kg)")
                                      .replace(/([a-z])([A-Z])/g, "$1 $2")}
                        </dt>
                        <dd>
                            <Facts value={v} />
                        </dd>
                    </div>
                ))}
        </dl>
    );
}
