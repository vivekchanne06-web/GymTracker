import { LoadingState } from "../components/ui/Feedback";
import { useState } from "react";
import { Link } from "react-router-dom";

import { useCalendar } from "../hooks/useCalendar";

import { CalendarStatus } from "../types/calendar.types";
import { WorkoutStatus } from "../types/workoutSession.types";

import { getIndiaDate, formatDate } from "../utils/date";


const weekdays = [
    "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"
];


const statusColors: Record<CalendarStatus, string> = {

    [CalendarStatus.COMPLETED]: "text-success",
    [CalendarStatus.IN_PROGRESS]: "text-primary-text",
    [CalendarStatus.READY]: "text-primary-text",
    [CalendarStatus.SKIPPED]: "text-danger",
    [CalendarStatus.AUTO_SKIPPED]: "text-danger",
    [CalendarStatus.CANCELLED]: "text-warning",
    [CalendarStatus.REST_DAY]: "text-text-secondary"

};


export default function CalendarPage() {

    const {
        calendar,
        today,
        loading,
        error,
        refresh
    } = useCalendar();


    // ==================== STATE ====================

    const currentDate = getIndiaDate();

    const [selectedMonth, setSelectedMonth] = useState(
        currentDate.slice(0, 7)
    );

    const [selectedDate, setSelectedDate] = useState(
        currentDate
    );


    // ==================== CALENDAR DATA ====================

    const calendarMap = new Map(
        calendar.map(day => [day.date, day])
    );

    const months = Array.from(
        new Set([
            currentDate.slice(0, 7),
            selectedMonth,
            ...calendar.map(day => day.date.slice(0, 7))
        ])
    ).sort().reverse();


    const [year, month] = selectedMonth
        .split("-")
        .map(Number);

    const firstDay = new Date(
        Date.UTC(year, month - 1, 1)
    );

    const daysInMonth = new Date(
        Date.UTC(year, month, 0)
    ).getUTCDate();

    const offset = (firstDay.getUTCDay() + 6) % 7;


    const cells = [
        ...Array.from({ length: offset }, () => null),

        ...Array.from(
            { length: daysInMonth },
            (_, index) => index + 1
        )
    ];


    // ==================== STATISTICS ====================

    const monthRecords = calendar.filter(
        day => day.date.startsWith(selectedMonth)
    );

    const countStatus = (status: CalendarStatus) =>
        monthRecords.filter(day => day.status === status).length;

    const selectedRecord = calendarMap.get(selectedDate);


    // ==================== PAGE ====================

    return (

        <div className="journal-layout calendar-layout space-y-6">

            <header className="space-y-3">

                <h1 className="text-2xl font-bold">
                    Workout Calendar
                </h1>

                <button
                    onClick={refresh}
                    disabled={loading}
                >
                    Refresh Calendar
                </button>

            </header>


            {loading && <LoadingState>Loading calendar…</LoadingState>}

            {error && (
                <p role="alert" className="text-danger">{error}</p>
            )}


            {!loading && !error && (

                <>

                    {/* Today's status */}

                    {today && (

                        <section className="space-y-2 rounded-card bg-surface p-4">

                            <h2 className="font-bold">
                                Today's Status
                            </h2>

                            <p>{formatDate(today.date)}</p>

                            <p className={statusColors[today.status]}>
                                {today.status}
                            </p>

                            {today.session && (

                                <Link
                                    to={
                                        today.session.status === WorkoutStatus.IN_PROGRESS
                                            ? "/workout"
                                            : `/history/${today.session._id}`
                                    }
                                    className="text-primary-text"
                                >
                                    View Workout
                                </Link>

                            )}

                        </section>

                    )}


                    {/* Month selector */}

                    <select
                        aria-label="Calendar month" value={selectedMonth}
                        onChange={event => {

                            const month = event.target.value;

                            setSelectedMonth(month);

                            setSelectedDate(
                                month === currentDate.slice(0, 7)
                                    ? currentDate
                                    : `${month}-01`
                            );

                        }}
                        className="rounded-input border border-border bg-surface p-3"
                    >

                        {months.map(month => (

                            <option key={month} value={month}>

                                {new Intl.DateTimeFormat("en-IN", {
                                    month: "long",
                                    year: "numeric",
                                    timeZone: "UTC"
                                }).format(new Date(`${month}-01`))}

                            </option>

                        ))}

                    </select>


                    {/* Calendar grid */}

                    <section className="space-y-3 rounded-card bg-surface p-4">

                        <div className="grid grid-cols-7 gap-1">

                            {weekdays.map(day => (

                                <div
                                    key={day}
                                    className="py-2 text-center text-sm font-semibold"
                                >
                                    {day}
                                </div>

                            ))}


                            {cells.map((day, index) => {

                                if (day === null) {

                                    return <div key={`empty-${index}`} />;

                                }

                                const date = `${selectedMonth}-${String(day).padStart(2, "0")}`;

                                const record = calendarMap.get(date);

                                const selected = selectedDate === date;

                                return (

                                    <button
                                        key={date}
                                        onClick={() => setSelectedDate(date)}
                                        title={`${date}: ${record?.status ?? "No record"}`}
                                        aria-pressed={selected}
                                        className={`min-h-14 rounded-input border p-1 ${
                                            selected
                                                ? "border-primary bg-fill"
                                                : "border-border"
                                        }`}
                                    >

                                        <span className={
                                            record
                                                ? statusColors[record.status]
                                                : "text-text-tertiary"
                                        }>
                                            {day}
                                        </span>

                                        {date === currentDate && (

                                            <span className="block text-xs">
                                                Today
                                            </span>

                                        )}

                                        {record && (

                                            <span className={`block text-xs ${statusColors[record.status]}`}>
                                                &#9679;
                                            </span>

                                        )}

                                    </button>

                                );

                            })}

                        </div>

                    </section>


                    {/* Selected day */}

                    <section className="space-y-2 rounded-card bg-surface p-4">

                        <h2 className="font-bold">
                            {formatDate(selectedDate)}
                        </h2>

                        <p>
                            Status: {selectedRecord?.status ?? "No record"}
                        </p>

                    </section>


                    {/* Monthly statistics */}

                    <section className="space-y-2 rounded-card bg-surface p-4">

                        <h2 className="text-xl font-bold">
                            Attendance Summary
                        </h2>

                        <p>
                            Completed: {countStatus(CalendarStatus.COMPLETED)}
                        </p>

                        <p>
                            Skipped: {countStatus(CalendarStatus.SKIPPED)}
                        </p>

                        <p>
                            Automatically skipped: {countStatus(CalendarStatus.AUTO_SKIPPED)}
                        </p>

                        <p>
                            Cancelled: {countStatus(CalendarStatus.CANCELLED)}
                        </p>

                        <p>
                            Rest days: {countStatus(CalendarStatus.REST_DAY)}
                        </p>

                    </section>


                    {/* Status legend */}

                    <section className="flex flex-wrap gap-4">

                        {Object.values(CalendarStatus).map(status => (

                            <span
                                key={status}
                                className={statusColors[status]}
                            >
                                &#9679; {status}
                            </span>

                        ))}

                    </section>

                </>

            )}

        </div>

    );

}
