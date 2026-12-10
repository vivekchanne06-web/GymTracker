import { useEffect, useState } from "react";

export type Theme = "system" | "light" | "dark";

const STORAGE_KEY = "gymtracker-theme";

const getStoredTheme = (): Theme => {

    try {

        const theme = localStorage.getItem(STORAGE_KEY);

        if (theme === "light" || theme === "dark") {
            return theme;
        }

    } catch {
        // Local storage may be unavailable
    }

    return "system";

};


export const useTheme = () => {

    const [theme, setTheme] =
        useState<Theme>(getStoredTheme);

    useEffect(() => {

        const root = document.documentElement;

        if (theme === "system") {
            root.removeAttribute("data-theme");
        } else {
            root.setAttribute("data-theme", theme);
        }

        try {

            localStorage.setItem(STORAGE_KEY, theme);

        } catch {
            // Theme still works without persistence
        }

    }, [theme]);

    return {
        theme,
        setTheme
    };

};