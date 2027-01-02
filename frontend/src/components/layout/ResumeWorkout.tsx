import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { IWorkoutSession } from "../../types/workoutSession.types";
import { formatTimer } from "../../utils/format";
import { duration } from "../workout/logging";

export default function ResumeWorkout({ session }: { session: IWorkoutSession }) {
    const [now, tick] = useState(Date.now);
    useEffect(() => {
        if (session.pausedAt) return;
        const timer = setInterval(() => tick(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [session.pausedAt]);
    return (
        <Link to="/workout" className="resume-workout">
            <Play size={17} fill="currentColor" />
            Resume workout
            <span>{session.pausedAt && "Paused · "}{formatTimer(duration(session, now))}</span>
        </Link>
    );
}
