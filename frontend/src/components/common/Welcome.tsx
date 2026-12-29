import { useState } from "react";
import { CalendarDays, Check, ChartNoAxesCombined, Dumbbell, Trophy, Timer, Moon } from "lucide-react";
import { baseURL } from "../../api/axios";
import equipment from "../../assets/equipment.svg";
import "./Welcome.css";

const features = [
    {
        name: "Plan",
        icon: CalendarDays,
        title: "Train smarter.",
        accent: "Grow stronger.",
        description: "Build a routine around your week, from your first lift to your next rest day.",
        badges: [
            [CalendarDays, "Push day"],
            [Moon, "Rest day"],
        ],
    },
    {
        name: "Log",
        icon: Dumbbell,
        title: "One set",
        accent: "at a time.",
        description: "Log weights and reps, check off sets and let the rest timer count you down.",
        badges: [
            [Timer, "Rest timer"],
            [Check, "Set logged"],
        ],
    },
    {
        name: "Progress",
        icon: ChartNoAxesCombined,
        title: "See how far",
        accent: "you’ve come.",
        description: "Compare your lifts over time and spot personal records in your training history.",
        badges: [
            [Trophy, "Personal best"],
            [ChartNoAxesCombined, "Strength"],
        ],
    },
] as const;

export default function Welcome() {
    const [selected, select] = useState(0);
    const feature = features[selected];
    return (
        <section className="welcome-tour" data-preview={feature.name}>
            <div className="tour-brand">
                <img src="/favicon.svg" alt="" width="36" />
                GymTracker
            </div>
            <div className="tour-art" aria-hidden="true" key={feature.name}>
                <div className="tour-orbit" />
                <img className="tour-weight" src={equipment} alt="" />
                {feature.badges.map(([Badge, label]) => (
                    <span key={label}>
                        <Badge size={20} />
                        {label}
                    </span>
                ))}
            </div>
            <div className="tour-details">
                <div className="tour-switch" role="group" aria-label="Explore GymTracker">
                    {features.map(({ name, icon: Icon }, i) => (
                        <button
                            key={name}
                            type="button"
                            aria-pressed={i === selected}
                            onClick={() => select(i)}
                        >
                            <Icon size={16} aria-hidden />
                            {name}
                        </button>
                    ))}
                </div>
                <div aria-live="polite" aria-atomic="true">
                    <h1>
                        {feature.title}
                        <br />
                        <span>{feature.accent}</span>
                    </h1>
                    <p>{feature.description}</p>
                </div>
                <a className="cta" href={baseURL + "/auth/google"}>
                    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                            fill="#4285f4"
                            d="M22.6 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.94a5.08 5.08 0 0 1-2.2 3.34v2.77h3.56c2.09-1.92 3.3-4.75 3.3-8.12"
                        />
                        <path
                            fill="#34a853"
                            d="M12 23c2.97 0 5.46-.98 7.3-2.63l-3.56-2.77c-.98.66-2.23 1.05-3.74 1.05-2.87 0-5.31-1.94-6.18-4.55H2.16v2.84A11 11 0 0 0 12 23"
                        />
                        <path
                            fill="#fbbc05"
                            d="M5.82 14.1a6.7 6.7 0 0 1 0-4.2V7.06H2.16a11 11 0 0 0 0 9.88z"
                        />
                        <path
                            fill="#ea4335"
                            d="M12 5.35c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.84 6.06L5.82 9.9C6.69 7.29 9.13 5.35 12 5.35"
                        />
                    </svg>
                    Continue with Google
                </a>
            </div>
        </section>
    );
}
