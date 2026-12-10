import { useState } from "react";

import { NavLink, useLocation } from "react-router-dom";

import Sheet from "../ui/Sheet";
import { Menu, X } from "lucide-react";

import type { ReactNode } from "react";

import { navigation } from "./navigation";


interface MobileNavigationProps {
    themeControl: ReactNode;
}


const primaryNavigation = navigation.filter(item =>
    ["/", "/workout", "/history", "/progress"].includes(item.path)
);


const secondaryNavigation = navigation.filter(item =>
    !["/", "/workout", "/history", "/progress"].includes(item.path)
);


export default function MobileNavigation({
    themeControl
}: MobileNavigationProps) {

    const [expanded, setExpanded] = useState(false);

    const { pathname } = useLocation();

    const secondaryActive = secondaryNavigation.some(item =>
        pathname === item.path ||
        pathname.startsWith(`${item.path}/`)
    );


    return (

        <div className="
            fixed inset-x-0 bottom-0 z-50
            glass mobile-dock
            md:hidden
        ">

            {/* More menu */}

            {expanded && (
                <Sheet title="More" onClose={() => setExpanded(false)}>

                <div className="
                    max-h-[60dvh] space-y-4
                    overflow-y-auto border-b border-border p-4
                ">

                    <nav aria-label="More navigation" className="grid grid-cols-2 gap-3">

                        {secondaryNavigation.map(item => {

                            const Icon = item.icon;

                            return (

                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    onClick={() => setExpanded(false)}
                                    className={({ isActive }) => `
                                        flex items-center gap-2
                                        rounded-input p-3 text-sm
                                        ${isActive
                                            ? "bg-primary/10 text-primary-text"
                                            : "bg-fill text-text-secondary"
                                        }
                                    `}
                                >

                                    <Icon size={20} />

                                    {item.label}

                                </NavLink>

                            );

                        })}

                    </nav>


                    <div className="space-y-2">

                        <p className="text-sm text-text-secondary">

                            Appearance

                        </p>

                        {themeControl}

                    </div>

                <button className="sheet-close" onClick={() => setExpanded(false)}>Close menu</button>
                </div></Sheet>

            )}


            {/* Bottom tabs */}

            <nav
                aria-label="Mobile navigation"
                className="
                    grid grid-cols-5 gap-1 px-2 pt-2
                    pb-[calc(0.5rem_+_env(safe-area-inset-bottom))]
                "
            >

                {primaryNavigation.map(item => {

                    const Icon = item.icon;

                    return (

                        <NavLink
                            key={item.path}
                            to={item.path}
                            end={item.path === "/"}
                            onClick={() => setExpanded(false)}
                            className={({ isActive }) => `
                                flex min-h-12 flex-col items-center
                                justify-center gap-1 rounded-input
                                text-[10px] font-medium
                                ${isActive
                                    ? "text-primary-text"
                                    : "text-text-tertiary"
                                }
                            `}
                        >

                            <Icon size={23} />

                            {item.label}

                        </NavLink>

                    );

                })}


                <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(previous => !previous)}
                    className={`
                        flex min-h-12 flex-col items-center
                        justify-center gap-1 rounded-input
                        text-[10px] font-medium
                        ${expanded || secondaryActive
                            ? "text-primary-text"
                            : "text-text-tertiary"
                        }
                    `}
                >

                    {expanded ? <X size={23} /> : <Menu size={23} />}

                    More

                </button>

            </nav>

        </div>

    );

}
