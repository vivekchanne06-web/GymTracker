import { RefreshCw } from "lucide-react";
import Body from "../features/Body";
import { useBodyAnalytics } from "../hooks/useBodyAnalytics";
import TrendChart from "../components/common/TrendChart";
import { notify } from "../utils/notify";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { confirmAction } from "../utils/confirm";
import { useState } from "react";
import { Link } from "react-router-dom";

import { useBodyMeasurements } from "../hooks/useBodyMeasurements";

import MeasurementForm from "../components/measurements/MeasurementForm";

import { formatDate } from "../utils/date";

import { formatWeight, formatMeasurement, formatPercentage } from "../utils/format";

export default function BodyMeasurementsPage() {
    const [showChart, showTrends] = useState(false);
    const [showGuide, guide] = useState(false);
    const trends = useBodyAnalytics(false);
    const tracker = useBodyMeasurements();

    const [editingId, setEditingId] = useState<string | null>(null);

    const { measurements, latestMeasurement, loading, error, busy, needsRefresh } = tracker;

    const disabled = busy || needsRefresh;

    const editingMeasurement = measurements.find((measurement) => measurement._id === editingId);

    // ==================== DELETE ====================

    const handleDelete = async (measurementId: string) => {
        if (disabled) return;

        if (!(await confirmAction("Delete this measurement permanently?"))) {
            return;
        }

        const result = await tracker.deleteBodyMeasurement(measurementId);

        if (result !== null) {
            notify("Measurement deleted");
            trends.refresh();
        }
        if (result !== null && editingId === measurementId) {
            setEditingId(null);
        }
    };

    // ==================== PAGE ====================

    return (
        <div className="stack measurement-layout">
            <header className="space-y-3">
                <h1 className="text-2xl font-bold">Body Measurements</h1>

                <div className="flex flex-wrap gap-4">
                    <button
                        aria-label="Refresh measurements"
                        title="Refresh measurements"
                        onClick={() => {
                            tracker.refresh();
                            trends.refresh();
                        }}
                        disabled={busy}
                    >
                        <RefreshCw size={18} aria-hidden />
                    </button>

                    <Link to="/progress" className="text-primary-text">
                        View Progress
                    </Link>
                </div>
            </header>
            {/* Loading and errors */}

            {loading && <LoadingState>Loading measurements…</LoadingState>}

            {tracker.mutating && <p>Saving changes...</p>}

            {error && (
                <p role="alert" className="text-danger">
                    {error}
                </p>
            )}

            {needsRefresh && !loading && (
                <p className="text-warning">Refresh your measurements before making changes.</p>
            )}

            {/* Add or edit measurement */}

            <section className="space-y-4 rounded-card bg-surface p-4">
                <h2 className="text-xl font-bold">
                    {editingMeasurement ? "Edit Measurement" : "Record Measurement"}
                </h2>

                {trends.progress && (
                    <details className="stack">
                        <summary>Latest values by measurement</summary>
                        {Object.entries(trends.progress.metrics)
                            .filter(([, v]) => v.displayValue != null)
                            .map(([k, v]) => (
                                <p key={k}>
                                    {k} · {v.displayValue} {v.displayUnit}
                                </p>
                            ))}
                    </details>
                )}
                <MeasurementForm
                    key={
                        editingMeasurement
                            ? `${editingMeasurement._id}-${editingMeasurement.updatedAt}`
                            : "new"
                    }
                    measurement={editingMeasurement}
                    disabled={disabled}
                    onCancel={editingMeasurement ? () => setEditingId(null) : undefined}
                    onSave={async (data) => {
                        const result = editingMeasurement
                            ? await tracker.updateBodyMeasurement(editingMeasurement._id, data)
                            : await tracker.addBodyMeasurement(data);

                        if (result !== null) {
                            notify("Measurement saved");
                            trends.refresh();

                            setEditingId(null);

                            return true;
                        }

                        return false;
                    }}
                />
            </section>

            {/* Latest measurement */}

            {latestMeasurement && (
                <section className="space-y-3 rounded-card bg-surface p-4">
                    <h2 className="text-xl font-bold">Latest Measurement</h2>

                    <p>{formatDate(latestMeasurement.date)}</p>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-input bg-fill p-3">
                            <p>Weight</p>

                            <p className="text-2xl font-bold">{formatWeight(latestMeasurement.weight)}</p>
                        </div>

                        <div className="rounded-input bg-fill p-3">
                            <p>Waist</p>

                            <p className="text-2xl font-bold">{formatMeasurement(latestMeasurement.waist)}</p>
                        </div>

                        <div className="rounded-input bg-fill p-3">
                            <p>Body Fat (recorded)</p>

                            <p className="text-2xl font-bold">
                                {formatPercentage(latestMeasurement.bodyFatPercentage)}
                            </p>
                        </div>
                    </div>
                </section>
            )}

            <details className="panel measurement-trends" onToggle={(e) => showTrends(e.currentTarget.open)}>
                <summary>Measurement trends</summary>
                {showChart && (
                    <>
                        {trends.progress && (
                            <TrendChart
                                title="Measurement trends"
                                records={trends.progress.history}
                                series={[
                                    "weight",
                                    "waist",
                                    "hip",
                                    "chest",
                                    "neck",
                                    "shoulders",
                                    "arms",
                                    "thighs",
                                    "calves",
                                    "bodyFatPercentage",
                                ].map((key) => ({
                                    key,
                                    label: key,
                                    unit: key === "weight" ? "kg" : key === "bodyFatPercentage" ? "%" : "in",
                                }))}
                            />
                        )}
                    </>
                )}
                {trends.error && <p role="alert">{trends.error}</p>}
            </details>
            <details className="panel" onToggle={(e) => guide(e.currentTarget.open)}>
                <summary>Measurement guide</summary>
                {showGuide && <Body />}
            </details>
            {/* Measurement history */}

            <section className="space-y-4">
                <h2 className="text-xl font-bold">Measurement History</h2>

                <p>Total records: {measurements.length}</p>

                {!loading && !error && measurements.length === 0 && (
                    <EmptyState>No measurements recorded yet.</EmptyState>
                )}

                {measurements.map((measurement) => (
                    <article
                        key={measurement._id}
                        className="space-y-3 rounded-card border border-border bg-surface p-4"
                    >
                        <h3 className="font-bold">{formatDate(measurement.date)}</h3>

                        <p>Weight: {formatWeight(measurement.weight)}</p>

                        {(
                            [
                                { name: "waist", label: "Waist" },
                                { name: "neck", label: "Neck" },
                                { name: "hip", label: "Hip" },
                                { name: "chest", label: "Chest" },
                                { name: "shoulders", label: "Shoulders" },
                                { name: "arms", label: "Arms" },
                                { name: "thighs", label: "Thighs" },
                                { name: "calves", label: "Calves" },
                            ] as const
                        ).map(
                            (field) =>
                                measurement[field.name] !== undefined && (
                                    <p key={field.name}>
                                        {field.label}: {formatMeasurement(measurement[field.name])}
                                    </p>
                                ),
                        )}

                        {measurement.bodyFatPercentage !== undefined && (
                            <p>Body fat: {formatPercentage(measurement.bodyFatPercentage)}</p>
                        )}

                        {measurement.notes && (
                            <p className="whitespace-pre-wrap">Notes: {measurement.notes}</p>
                        )}

                        <div className="flex gap-4">
                            <button
                                onClick={() => {
                                    setEditingId(measurement._id);
                                    requestAnimationFrame(() =>
                                        document
                                            .querySelector<HTMLInputElement>(
                                                ".measurement-layout input[name=date]",
                                            )
                                            ?.focus(),
                                    );
                                }}
                                disabled={disabled}
                                className="text-primary-text"
                            >
                                Edit
                            </button>

                            <button
                                onClick={() => void handleDelete(measurement._id)}
                                disabled={disabled}
                                className="text-danger"
                            >
                                Delete
                            </button>
                        </div>
                    </article>
                ))}
                {tracker.cursor && (
                    <button disabled={disabled} onClick={tracker.loadMore}>
                        Older measurements
                    </button>
                )}
            </section>
        </div>
    );
}
