import { Suspense } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { House, CalendarDays, Dumbbell, ChartNoAxesCombined, MessagesSquare } from "lucide-react";
import WorkoutFeedback from "../common/WorkoutFeedback";
import InstallApp from "../common/InstallApp";
import { useRead } from "../../api/client";
const links = [
    ["/", "Today", House],
    ["/plans", "Plan", CalendarDays],
    ["/workout", "Workout", Dumbbell],
    ["/progress", "Progress", ChartNoAxesCombined],
    ["/coach", "Coach", MessagesSquare],
] as const;
export default function AppLayout() {
    const { pathname } = useLocation();
    const account = useRead<{ name: string }>("/profile");
    return (
        <div className="frame13" key={pathname}>
            <a className="skip-link" href="#content">
                Skip to content
            </a>
            <WorkoutFeedback />
            <nav aria-label="Main" className="nav13">
                {links.map(([path, label, Icon]) => (
                    <NavLink key={path} to={path}>
                        <Icon size={22} />
                        {label}
                    </NavLink>
                ))}
            </nav>
            <main className="app-content shell13" id="content" tabIndex={-1}>
                <header className="between mb-4">
                    <Link className="row13 font-bold" to="/">
                        <img src="/favicon.svg" alt="" width="36" /> GymTracker
                    </Link>
                    <Link className="avatar" aria-label="Profile" to="/profile">
                        {account.data?.name?.slice(0, 1).toUpperCase() || "Me"}
                    </Link>
                </header>
                <Suspense fallback={<p role="status">Opening…</p>}>
                    <Outlet />
                </Suspense>
                <InstallApp />
            </main>
        </div>
    );
}
