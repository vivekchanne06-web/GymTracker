import buddy from "../../assets/buddy.svg";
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
    return <img width={celebrate ? 96 : 78} height={celebrate ? 96 : 78} src={buddy} alt="" />;
}

export function Initials({ name }: { name?: string }) {
    return (
        <span className="avatar">
            {name
                ?.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase() || "Me"}
        </span>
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
