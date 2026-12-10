import TrendChart from "../components/common/TrendChart";
import { LoadingState, EmptyState } from "../components/ui/Feedback";
import { Link } from "react-router-dom";

import { useBodyAnalytics } from "../hooks/useBodyAnalytics";

import { formatDate } from "../utils/date";

import {
    formatWeight,
    formatMeasurement,
    formatPercentage,
    formatNumber
} from "../utils/format";


interface MetricProps {
    label: string;
    value: string | number;
}


function Metric({ label, value }: MetricProps) {

    return (
        <div className="space-y-1 rounded-input bg-fill p-3">
            <p className="text-sm text-text-secondary">
                {label}
            </p>

            <p className="text-xl font-bold">
                {value}
            </p>
        </div>
    );

}


export default function ProgressPage() {

    const {
        composition,
        progress,
        loading,
        error,
        refresh
    } = useBodyAnalytics();


    return (

        <div className="journal-layout analytics-layout space-y-6">

            {/* Header */}

            <header className="space-y-3">

                <h1 className="text-2xl font-bold">
                    Body Progress
                </h1>

                <div className="flex flex-wrap gap-4">

                    <button
                        onClick={refresh}
                        disabled={loading}
                    >
                        Refresh Analytics
                    </button>

                    <Link
                        to="/measurements"
                        className="text-primary-text"
                    >
                        Record Measurements
                    </Link>

                </div>

            </header>


            {/* Loading and errors */}

            {loading && <LoadingState>Loading analytics…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}


            {!loading && !error && (

                <>

                    {progress && <TrendChart title="Measurement trends" records={progress.history} series={[{key:"weight",label:"Weight",unit:"kg"},{key:"waist",label:"Waist",unit:"in"},{key:"bodyFatPercentage",label:"Body fat",unit:"%"}]}/>}
                    {/* Tracking overview */}

                    {progress && (

                        <section className="space-y-3 rounded-card bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Tracking Overview
                            </h2>

                            <div className="grid grid-cols-2 gap-3">

                                <Metric
                                    label="Tracking Days"
                                    value={progress.trackingDays}
                                />

                                <Metric
                                    label="Total Measurements"
                                    value={progress.totalMeasurements}
                                />

                                <Metric
                                    label="Tracking Started"
                                    value={formatDate(progress.trackingStartedAt)}
                                />

                                <Metric
                                    label="Latest Measurement"
                                    value={formatDate(progress.latestMeasurementAt)}
                                />

                            </div>

                        </section>

                    )}


                    {/* Body composition */}

                    <section className="space-y-3 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Body Composition
                        </h2>

                        {composition ? (

                            <>

                                <p>
                                    As of {formatDate(composition.date)}
                                </p>

                                <div className="grid grid-cols-2 gap-3">

                                    <Metric
                                        label="Body Weight"
                                        value={formatWeight(composition.weight)}
                                    />

                                    <Metric
                                        label="Height"
                                        value={`${composition.height} cm`}
                                    />

                                    <Metric
                                        label="Waist"
                                        value={formatMeasurement(composition.waist)}
                                    />

                                    <Metric
                                        label="BMI"
                                        value={formatNumber(composition.bmi)}
                                    />

                                    <Metric
                                        label="Body Fat"
                                        value={formatPercentage(
                                            composition.bodyFatPercentage
                                        )}
                                    />

                                    <Metric
                                        label="Fat Mass"
                                        value={formatWeight(composition.fatMass)}
                                    />

                                    <Metric
                                        label="Lean Body Mass"
                                        value={formatWeight(composition.leanBodyMass)}
                                    />

                                    <Metric
                                        label="Waist-to-Height Ratio"
                                        value={
                                            composition.waistToHeightRatio == null
                                                ? "N/A"
                                                : formatNumber(
                                                    composition.waistToHeightRatio
                                                )
                                        }
                                    />

                                </div>

                                <p className="text-sm text-text-secondary">
                                    Body composition values may include estimates.
                                </p>

                            </>

                        ) : (

                            <>

                                <p>
                                    Profile and body measurements are required.
                                </p>

                                <Link
                                    to="/profile"
                                    className="text-primary-text"
                                >
                                    View Profile
                                </Link>

                            </>

                        )}

                    </section>


                    {/* Weight progress */}

                    {progress && (

                        <section className="space-y-3 rounded-card bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Weight Progress
                            </h2>

                            <div className="grid grid-cols-2 gap-3">

                                <Metric
                                    label="Starting Weight"
                                    value={formatWeight(progress.weight.starting)}
                                />

                                <Metric
                                    label="Current Weight"
                                    value={formatWeight(progress.weight.current)}
                                />

                                <Metric
                                    label="Lowest Weight"
                                    value={formatWeight(progress.weight.lowest)}
                                />

                                <Metric
                                    label="Highest Weight"
                                    value={formatWeight(progress.weight.highest)}
                                />

                                <Metric
                                    label="Weight Lost"
                                    value={formatWeight(progress.weight.lost)}
                                />

                                <Metric
                                    label="Weight Loss Percentage"
                                    value={formatPercentage(
                                        progress.weight.lossPercentage
                                    )}
                                />

                                <Metric
                                    label="Average Weekly Loss"
                                    value={formatWeight(
                                        progress.weight.averageWeeklyLoss
                                    )}
                                />

                                <Metric
                                    label="Target Weight"
                                    value={formatWeight(progress.weight.target)}
                                />

                                <Metric
                                    label="Weight Remaining"
                                    value={formatWeight(progress.weight.remaining)}
                                />

                            </div>

                        </section>

                    )}


                    {/* Waist progress */}

                    {progress && (

                        <section className="space-y-3 rounded-card bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Waist Progress
                            </h2>

                            <div className="grid grid-cols-2 gap-3">

                                <Metric
                                    label="Starting Waist"
                                    value={formatMeasurement(
                                        progress.waist.starting
                                    )}
                                />

                                <Metric
                                    label="Current Waist"
                                    value={formatMeasurement(
                                        progress.waist.current
                                    )}
                                />

                                <Metric
                                    label="Waist Lost"
                                    value={formatMeasurement(
                                        progress.waist.lost
                                    )}
                                />

                                <Metric
                                    label="Target Waist"
                                    value={formatMeasurement(
                                        progress.waist.target
                                    )}
                                />

                                <Metric
                                    label="Waist Remaining"
                                    value={formatMeasurement(
                                        progress.waist.remaining
                                    )}
                                />

                            </div>

                        </section>

                    )}


                    {/* Measurement progress history */}

                    {progress && (

                        <section className="space-y-3 rounded-card bg-surface p-4">

                            <h2 className="text-xl font-bold">
                                Progress History
                            </h2>

                            <div className="overflow-x-auto">

                                <table className="w-full text-left">

                                    <thead>

                                        <tr className="border-b border-border">

                                            <th className="p-3">Date</th>
                                            <th className="p-3">Weight</th>
                                            <th className="p-3">Waist</th>
                                            <th className="p-3">Body Fat</th>

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {[...progress.history]
                                            .reverse()
                                            .map((item, index) => (

                                                <tr
                                                    key={`${item.date}-${index}`}
                                                    className="border-b border-border"
                                                >

                                                    <td className="p-3">
                                                        {formatDate(item.date)}
                                                    </td>

                                                    <td className="p-3">
                                                        {formatWeight(item.weight)}
                                                    </td>

                                                    <td className="p-3">
                                                        {formatMeasurement(item.waist)}
                                                    </td>

                                                    <td className="p-3">
                                                        {formatPercentage(
                                                            item.bodyFatPercentage
                                                        )}
                                                    </td>

                                                </tr>

                                            ))}

                                    </tbody>

                                </table>

                            </div>

                        </section>

                    )}


                    {!progress && (

                        <EmptyState>No measurement progress recorded yet.</EmptyState>

                    )}

                </>

            )}

        </div>

    );

}
