import type { Athlete } from "./Setup";
import { createContext } from "react";
export const setupSteps = ["about", "training", "equipment", "personal", "plan"] as const;
export type SetupStep = (typeof setupSteps)[number];
export type Checklist = { onProfile?: (profile: Athlete) => void; steps?: string[]; update: (steps: string[]) => void };

export const SetupProgress = createContext<Checklist>({ update: () => {} });
