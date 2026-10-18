import { getMoonCalendarOffset } from "@/lib/moon-utils";
import { MOON_PHASES, type MoonDetails, type MoonEclipse, type MoonPhaseEvent } from "@/types/moon";

function numeric(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}
function timestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
function phaseEvent(value: unknown): value is MoonPhaseEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as MoonPhaseEvent;
  return MOON_PHASES.includes(event.phase) && timestamp(event.time);
}
function eclipseEvent(value: unknown): value is MoonEclipse {
  if (!value || typeof value !== "object") return false;
  const event = value as MoonEclipse;
  return (
    timestamp(event.peak) &&
    (event.body === "moon"
      ? ["penumbral", "partial", "total"].includes(event.kind)
      : event.body === "sun" && ["partial", "annular", "total"].includes(event.kind))
  );
}

export function normalizeMoonDetails(raw: unknown, date: string, timeZone: string): MoonDetails {
  const row = raw && typeof raw === "object" ? (raw as Partial<MoonDetails>) : null;
  if (
    !row ||
    row.date !== date ||
    row.timeZone !== timeZone ||
    !timestamp(row.referenceTime) ||
    typeof row.isCurrentDay !== "boolean" ||
    !numeric(row.phaseAngle, 0, 360) ||
    row.phaseAngle === 360 ||
    !numeric(row.illumination, 0, 1) ||
    !numeric(row.ageDays, 0, 35) ||
    !numeric(row.cycleLengthDays, 25, 35) ||
    row.ageDays > row.cycleLengthDays ||
    !numeric(row.distanceKm, 300_000, 450_000) ||
    !numeric(row.zodiacIndex, 0, 11) ||
    !Number.isInteger(row.zodiacIndex) ||
    !timestamp(row.nextNewMoon) ||
    Date.parse(row.nextNewMoon) < Date.parse(row.referenceTime) ||
    (row.phaseOnDate !== null && !phaseEvent(row.phaseOnDate)) ||
    !Array.isArray(row.upcomingPhases) ||
    row.upcomingPhases.length !== 4 ||
    !row.upcomingPhases.every(phaseEvent) ||
    !Array.isArray(row.eclipses) ||
    row.eclipses.length !== 2 ||
    !row.eclipses.every(eclipseEvent) ||
    new Set(row.eclipses.map((event) => event.body)).size !== 2
  )
    throw new Error("Invalid moon data.");
  if (
    getMoonCalendarOffset(row.referenceTime, date, timeZone) !== 0 ||
    (row.phaseOnDate && getMoonCalendarOffset(row.phaseOnDate.time, date, timeZone) !== 0) ||
    row.upcomingPhases.some(
      (event, index, events) => event.time < row.referenceTime! || (index > 0 && event.time <= events[index - 1].time),
    ) ||
    row.eclipses.some((event) => event.peak < row.referenceTime!)
  )
    throw new Error("Invalid moon event date.");
  return {
    date,
    timeZone,
    referenceTime: row.referenceTime,
    isCurrentDay: row.isCurrentDay,
    phaseAngle: row.phaseAngle,
    illumination: row.illumination,
    ageDays: row.ageDays,
    cycleLengthDays: row.cycleLengthDays,
    distanceKm: row.distanceKm,
    zodiacIndex: row.zodiacIndex,
    nextNewMoon: row.nextNewMoon,
    phaseOnDate: row.phaseOnDate,
    upcomingPhases: row.upcomingPhases,
    eclipses: row.eclipses,
  };
}

export async function fetchMoonDetails(date: string, timeZone: string, signal?: AbortSignal): Promise<MoonDetails> {
  const params = new URLSearchParams({ date, timezone: timeZone });
  const response = await fetch(`/api/astronomy/moon?${params}`, { signal });
  if (!response.ok) throw new Error("Unable to load moon data.");
  return normalizeMoonDetails(await response.json(), date, timeZone);
}
