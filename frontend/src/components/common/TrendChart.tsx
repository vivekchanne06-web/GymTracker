import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "../../utils/date";

interface Series {
    key: string;
    label: string;
    unit: string;
}
export default function TrendChart<T extends { date: string }>({
    title,
    records,
    series,
}: {
    title: string;
    records: T[];
    series: Series[];
}) {
    const [selected, setSelected] = useState(series[0].key);
    const metric = series.find((s) => s.key === selected)!;
    const data = useMemo(
        () =>
            records
                .map((row) => {
                    const value = row[metric.key as keyof T];
                    return {
                        time: Date.parse(row.date),
                        value: typeof value === "number" && Number.isFinite(value) ? value : null,
                    };
                })
                .filter((row) => Number.isFinite(row.time))
                .sort((a, b) => a.time - b.time),
        [records, metric.key],
    );
    return (
        <section className="space-y-4 rounded-card bg-surface p-4">
            <h2 className="text-xl font-bold">{title}</h2>
            <label className="flex flex-wrap items-center gap-3">
                Metric
                <select
                    className="rounded-input bg-fill p-2"
                    value={selected}
                    onChange={(e) => setSelected(e.target.value)}
                >
                    {series.map((s) => (
                        <option value={s.key} key={s.key}>
                            {s.label} ({s.unit})
                        </option>
                    ))}
                </select>
            </label>
            {data.some((row) => row.value !== null) ? (
                <ResponsiveContainer width="100%" height={200} minWidth={0}>
                    <LineChart
                        data={data}
                        accessibilityLayer
                        margin={{ left: 0, right: 16, top: 10, bottom: 0 }}
                    >
                        <CartesianGrid vertical={false} stroke="var(--color-border)" />
                        <XAxis
                            dataKey="time"
                            type="number"
                            domain={["dataMin", "dataMax"]}
                            scale="time"
                            minTickGap={55}
                            tickFormatter={(time) => formatDate(new Date(time).toISOString().slice(0, 10))}
                            tick={{ fontSize: 12, fill: "var(--color-text-secondary)" }}
                        />
                        <YAxis
                            width={48}
                            domain={["auto", "auto"]}
                            tick={{ fontSize: 12, fill: "var(--color-text-secondary)" }}
                        />
                        <Tooltip
                            labelFormatter={(time) =>
                                formatDate(new Date(Number(time)).toISOString().slice(0, 10))
                            }
                            contentStyle={{ background: "var(--color-surface)", borderRadius: 12 }}
                        />
                        <Line
                            dataKey="value"
                            name={metric.label}
                            unit={" " + metric.unit}
                            stroke={
                                title.includes("Measurement")
                                    ? "var(--pink)"
                                    : selected === "unpausedSeconds"
                                      ? "var(--teal)"
                                      : "var(--orange)"
                            }
                            strokeWidth={3}
                            dot={data.length <= 90 ? { r: 3 } : false}
                            isAnimationActive={false}
                        />
                    </LineChart>
                </ResponsiveContainer>
            ) : (
                <p>No recorded {metric.label.toLowerCase()} values yet.</p>
            )}
        </section>
    );
}
