import { MOON_PHASES } from "@/types/moon";

export function getMoonPhase(angle: number) {
  return MOON_PHASES[Math.round((((angle % 360) + 360) % 360) / 45) % 8];
}

export function getMoonCalendarOffset(eventTime: string, selectedDate: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(eventTime));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return Math.round(
    (Date.parse(`${part("year")}-${part("month")}-${part("day")}T00:00:00Z`) -
      Date.parse(`${selectedDate}T00:00:00Z`)) /
      86_400_000,
  );
}

// An orthographic schematic of the illuminated hemisphere, with north up.
export function getMoonDiscPath(illumination: number, waxing: boolean) {
  const fraction = Math.max(0, Math.min(1, illumination));
  const radius = Math.abs(1 - 2 * fraction) * 40;
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = fraction > 0.5 ? outerSweep : 1 - outerSweep;
  return `M50 10 A40 40 0 0 ${outerSweep} 50 90 ${radius < 0.001 ? "L50 10" : `A${radius} 40 0 0 ${innerSweep} 50 10`} Z`;
}
