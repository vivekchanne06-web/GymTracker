import { NavLink } from "react-router-dom";

import { Dumbbell } from "lucide-react";

import type { ReactNode } from "react";

import { navigation } from "./navigation";


interface SidebarProps {
    themeControl: ReactNode;
}


export default function Sidebar({
    themeControl
}: SidebarProps) {

    return (

        <aside className="
            fixed inset-y-0 left-0 z-40
            hidden w-64 flex-col
            border-r border-border
            glass p-4
            md:flex
        ">

            {/* Branding */}

            <NavLink
                to="/"
                className="mb-8 flex items-center gap-3 px-2 py-3"
            >

                <div className="
                    flex size-11 items-center justify-center
                    rounded-button bg-primary
                    text-primary-foreground
                ">

                    <Dumbbell size={24} />

                </div>


                <div>

                    <span className="text-lg font-bold">

                        GymTracker

                    </span>

                    <p className="text-xs text-text-secondary">

                        Training journal

                    </p>

                </div>

            </NavLink>


            {/* Navigation */}

            <nav
                aria-label="Main navigation"
                className="flex-1 space-y-1 overflow-y-auto"
            >

                {navigation.map(item => {

                    const Icon = item.icon;

                    return (

                        <NavLink
                            key={item.path}
                            to={item.path}
                            end={item.path === "/"}
                            className={({ isActive }) => `
                                flex items-center gap-3
                                rounded-input px-4 py-3
                                text-sm font-medium
                                transition-colors duration-200
                                ${isActive
                                    ? "bg-primary/10 text-primary-text"
                                    : "text-text-secondary hover:bg-fill hover:text-text-primary"
                                }
                            `}
                        >

                            <Icon size={21} />

                            {item.label}

                        </NavLink>

                    );

                })}

            </nav>


            {/* Appearance */}

            <div className="space-y-3 border-t border-border pt-4">

                <p className="px-2 text-xs font-medium text-text-secondary">

                    APPEARANCE

                </p>

                {themeControl}

            </div>

        </aside>

    );

}
