import SyncStatus from "../../offline/SyncStatus";
import { Suspense } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
    BookOpen,
    UserRound,
    House,
    CalendarDays,
    Dumbbell,
    ChartNoAxesCombined,
    Sparkles,
} from "lucide-react";
import { Initials } from "../ui/Kit";
import WorkoutFeedback from "../common/WorkoutFeedback";
import InstallApp from "../common/InstallApp";
import { useRead } from "../../api/client";
const links = [
    ["/", "Today", House],
    ["/plans", "Plan", CalendarDays],
    ["/workout", "Workout", Dumbbell],
    ["/progress", "Progress", ChartNoAxesCombined],
    ["/coach", "Coach", Sparkles],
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
            <aside className="rail">
                <Link to="/" className="brand">
                    <img src="/favicon.svg" width="36" alt="" />
                    GymTracker
                </Link>
                <nav aria-label="Main" className="nav13">
                    {links.map(([path, label, Icon]) => (
                        <NavLink key={path} to={path}>
                            <Icon size={22} />
                            {label}
                        </NavLink>
                    ))}
                </nav>
                <div className="utilities">
                    <NavLink to="/exercises">
                        <BookOpen size={20} />
                        Exercise library
                    </NavLink>
                    <NavLink to="/profile">
                        <UserRound size={20} />
                        Profile
                    </NavLink>
                </div>
                <Link className="account" to="/profile">
                    <Initials name={account.data?.name} />
                    {account.data?.name}
                </Link>
            </aside>
            <main className="app-content shell13" id="content" tabIndex={-1}>
                <header className="between mb-4">
                    <Link className="row13 font-bold" to="/">
                        <img src="/favicon.svg" alt="" width="36" />{" "}
                        {links.find(([path]) => path === pathname)?.[1] || "GymTracker"}
                    </Link>
                    <Link className="mobile-account" to="/profile">
                        <span className="sr-only">Profile </span>
                        <Initials name={account.data?.name} />
                    </Link>
                </header>
                <SyncStatus />
                <Suspense fallback={<p role="status">Opening…</p>}>
                    <Outlet />
                    <InstallApp />
                </Suspense>
            </main>
        </div>
    );
}
