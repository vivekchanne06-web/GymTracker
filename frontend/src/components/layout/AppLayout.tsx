import SyncStatus from "../../offline/SyncStatus";
import { Suspense, useState, useLayoutEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { House, CalendarDays, Dumbbell, ChartNoAxesCombined, Sparkles } from "lucide-react";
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
    const [dock, setDock] = useState<HTMLDivElement | null>(null);
    useLayoutEffect(() => {
        document.getElementById("content")?.scrollTo(0, 0);
    }, [pathname]);
    const section = "/" + pathname.split("/")[1];
    const current =
        section === "/calendar"
            ? "/"
            : section === "/exercises"
              ? "/plans"
              : section === "/history" || section === "/measurements"
                ? "/progress"
                : section;
    const account = useRead<{ name: string }>("/profile");
    return (
        <div className="frame13">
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
                        <Link
                            key={path}
                            to={path}
                            className={current === path ? "active" : undefined}
                            aria-current={
                                current === path ? (pathname === path ? "page" : "location") : undefined
                            }
                        >
                            <Icon size={22} />
                            {label}
                        </Link>
                    ))}
                </nav>
                <div className="resume-slot" ref={setDock} />
                <Link
                    className="account"
                    to="/profile"
                    aria-current={pathname === "/profile" ? "page" : undefined}
                >
                    <span className="sr-only">Profile and settings </span>
                    <Initials name={account.data?.name} />
                    {account.data?.name}
                </Link>
            </aside>
            <main className="app-content shell13" id="content" tabIndex={-1}>
                <header className="between mb-4">
                    <span className="row13 font-bold">
                        <img src="/favicon.svg" alt="" width="36" />
                        GymTracker
                    </span>
                    <Link className="mobile-account" to="/profile">
                        <span className="sr-only">Profile and settings </span>
                        <Initials name={account.data?.name} />
                    </Link>
                </header>
                <SyncStatus dock={pathname === "/workout" ? null : dock} />
                <Suspense fallback={<p role="status">Opening…</p>}>
                    <Outlet key={pathname} />
                    {pathname === "/profile" && <InstallApp />}
                </Suspense>
            </main>
        </div>
    );
}
