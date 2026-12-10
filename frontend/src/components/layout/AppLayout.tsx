import InstallApp from "../common/InstallApp";
import { Suspense } from "react";
import { LoadingState } from "../ui/Feedback";
import { Outlet } from "react-router-dom";

import { useTheme } from "../../hooks/useTheme";

import ThemeSwitcher from "../common/ThemeSwitcher";

import WorkoutFeedback from "../common/WorkoutFeedback";
import Sidebar from "./Sidebar";
import MobileNavigation from "./MobileNavigation";


export default function AppLayout() {

    const { theme, setTheme } = useTheme();


    return (

        <div className="
            ambient-background min-h-dvh
            bg-background text-text-primary
        ">

            <a className="skip-link" href="#content">Skip to content</a>
            <WorkoutFeedback />

            <Sidebar
                themeControl={
                    <ThemeSwitcher
                        theme={theme}
                        onChange={setTheme}
                    />
                }
            />


            {/* Main content */}

            <main id="content" tabIndex={-1} className="
                min-h-dvh
                pb-[calc(5rem_+_env(safe-area-inset-bottom))]
                md:pb-8 md:pl-64
            ">

                <div className="
                    app-content mx-auto w-full max-w-6xl
                    px-4 py-6
                    md:px-8 md:py-8
                ">

                    <Suspense fallback={<LoadingState>Opening page…</LoadingState>}><Outlet /></Suspense>
                    <div className="mt-4"><InstallApp /></div>

                </div>

            </main>


            {/* Mobile navigation */}

            <MobileNavigation
                themeControl={
                    <ThemeSwitcher
                        theme={theme}
                        onChange={setTheme}
                    />
                }
            />

        </div>

    );

}
