import { useState } from "react";
const regions = [
    ["Shoulders", "M27 34Q15 35 16 54L27 49Z"],
    ["Chest", "M28 35L49 37V54Q23 61 28 35Z"],
    ["Abs", "M38 58H49V90L39 83Z"],
    ["Biceps", "M17 54L26 51L20 74L12 72Z"],
    ["Forearms", "M12 74L20 76L10 105L5 102Z"],
    ["Quads", "M28 106L44 112L44 150L33 145Z"],
    ["Adductors", "M45 109L49 107L45 137Z"],
    ["Hip Flexors", "M31 89L47 96L43 107L30 102Z"],
];
const back = [
    ["Back", "M27 36L49 32V88L34 78Z"],
    ["Triceps", "M17 54L26 51L20 74L12 72Z"],
    ["Glutes", "M30 89L49 90V109Q22 117 30 89Z"],
    ["Hamstrings", "M30 113H47L43 149L34 147Z"],
    ["Calves", "M34 154H44Q47 166 38 191Q30 165 34 154Z"],
];
export function Muscles({ names, size = 68 }: { names: string[]; size?: number }) {
    return (
        <span className="inline-block shrink-0" style={{ width: size }}>
            <Body groups={names.map((name) => ({ name, primary: 1 }))} illustration />
        </span>
    );
}
export default function Body({
    groups,
    illustration = false,
}: {
    illustration?: boolean;
    groups?: { name: string; primary: number }[];
}) {
    const [view, choose] = useState("Both");
    const max = Math.max(1, ...(groups || []).map((g) => g.primary));
    return (
        <>
            {groups && !illustration && (
                <div className="row13">
                    {["Front", "Back", "Both"].map((v) => (
                        <button key={v} aria-pressed={view === v} onClick={() => choose(v)}>
                            {v}
                        </button>
                    ))}
                </div>
            )}
            <svg
                className="mx-auto max-w-full"
                viewBox={view === "Both" ? "0 0 240 208" : view === "Front" ? "0 0 100 208" : "125 0 100 208"}
                width="310"
                role="img"
                aria-label={
                    illustration
                        ? "Primary muscles: " + groups?.map((g) => g.name).join(", ")
                        : groups
                          ? "Front and rear working set exposure, values listed below"
                          : "Measurement locations from neck to calves"
                }
            >
                {(groups ? [0, 1] : [0]).map((side) => (
                    <g key={side} transform={"translate(" + side * 125 + " 0)"}>
                        <ellipse cx="50" cy="16" rx="11" ry="14" fill="var(--color-fill)" />
                        {[0, 1].map((m) => (
                            <g key={m} transform={m ? "translate(100) scale(-1 1)" : ""}>
                                <path
                                    fill="var(--color-fill)"
                                    d="M50 25H44L42 31L25 35Q14 36 12 68L3 105L8 114L15 101L28 58L33 82L26 107L32 152Q29 163 36 193L31 201H45L46 156L50 116Z"
                                />
                                {groups &&
                                    (side ? back : regions).map(([name, d]) => {
                                        const count = groups.find((g) => g.name === name)?.primary || 0;
                                        return (
                                            <path
                                                key={name}
                                                d={d}
                                                fill="var(--blue-ink)"
                                                opacity={count ? 0.4 + (0.6 * count) / max : 0.08}
                                            >
                                                <title>{illustration ? name : name + " · " + count}</title>
                                            </path>
                                        );
                                    })}
                            </g>
                        ))}
                    </g>
                ))}
                {!groups &&
                    ["Neck", "Shoulders", "Chest", "Arms", "Waist", "Hip", "Thighs", "Calves"].map(
                        (label, i) => {
                            const y = [28, 38, 51, 65, 81, 102, 128, 169][i];
                            return (
                                <g key={label}>
                                    <path
                                        d={"M" + [50, 74, 61, 80, 50, 50, 62, 61][i] + " " + y + "H122"}
                                        stroke="var(--pink)"
                                        strokeDasharray="3 2"
                                    />
                                    <text x="127" y={y + 3} fill="currentColor" fontSize="10">
                                        {label}
                                    </text>
                                </g>
                            );
                        },
                    )}
            </svg>
        </>
    );
}
