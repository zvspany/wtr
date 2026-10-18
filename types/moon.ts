export const MOON_PHASES = [
  "new",
  "waxingCrescent",
  "firstQuarter",
  "waxingGibbous",
  "full",
  "waningGibbous",
  "lastQuarter",
  "waningCrescent",
] as const;
export type MoonPhase = (typeof MOON_PHASES)[number];
export interface MoonPhaseEvent {
  phase: MoonPhase;
  time: string;
}
export interface MoonEclipse {
  body: "moon" | "sun";
  kind: "penumbral" | "partial" | "annular" | "total";
  peak: string;
}
export interface MoonDetails {
  date: string;
  timeZone: string;
  referenceTime: string;
  isCurrentDay: boolean;
  phaseAngle: number;
  illumination: number;
  ageDays: number;
  cycleLengthDays: number;
  distanceKm: number;
  zodiacIndex: number;
  nextNewMoon: string;
  phaseOnDate: MoonPhaseEvent | null;
  upcomingPhases: MoonPhaseEvent[];
  eclipses: MoonEclipse[];
}
