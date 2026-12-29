import { Monitor, Sun, Moon } from "lucide-react";

import type { Theme } from "../../hooks/useTheme";

interface ThemeSwitcherProps {
    theme: Theme;
    onChange: (theme: Theme) => void;
}

const options = [
    ["light", "Light", Sun],
    ["dark", "Dark", Moon],
    ["system", "System", Monitor],
] as const;

export default function ThemeSwitcher({ theme, onChange }: ThemeSwitcherProps) {
    return (
        <div role="group" aria-label="Appearance" className="appearance">
            {options.map(([value, label, Icon]) => (
                <button
                    key={value}
                    type="button"
                    aria-pressed={theme === value}
                    onClick={() => onChange(value)}
                >
                    <Icon size={16} aria-hidden />
                    {label}
                </button>
            ))}
        </div>
    );
}
