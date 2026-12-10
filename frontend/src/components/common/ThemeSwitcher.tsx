import { Monitor, Sun, Moon } from "lucide-react";

import type { Theme } from "../../hooks/useTheme";


interface ThemeSwitcherProps {
    theme: Theme;
    onChange: (theme: Theme) => void;
}


const options = [
    {
        value: "system",
        label: "System",
        icon: Monitor
    },
    {
        value: "light",
        label: "Light",
        icon: Sun
    },
    {
        value: "dark",
        label: "Dark",
        icon: Moon
    }
] as const;


export default function ThemeSwitcher({
    theme,
    onChange
}: ThemeSwitcherProps) {

    return (

        <div
            role="group"
            aria-label="Appearance"
            className="flex rounded-input bg-fill-tertiary p-1"
        >

            {options.map(({ value, label, icon: Icon }) => (

                <button
                    key={value}
                    type="button"
                    aria-pressed={theme === value}
                    onClick={() => onChange(value)}
                    className={`
                        pressable
                        flex flex-1 items-center justify-center
                        gap-1 rounded-[9px] px-1 py-2.5
                        text-sm font-medium

                        ${
                            theme === value
                                ? "bg-surface-elevated text-text-primary shadow-sm"
                                : "text-text-secondary"
                        }
                    `}
                >

                    <Icon size={16} />

                    {label}

                </button>

            ))}

        </div>

    );

}
