import {
  Body,
  EclipticGeoMoon,
  Illumination,
  KM_PER_AU,
  MoonPhase,
  SearchGlobalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonPhase,
} from "astronomy-engine";
import { ByteLruCache } from "@/lib/byte-lru-cache";
import { solarLocalTime } from "@/lib/solar";
import { getCurrentForecastDate } from "@/lib/forecast-utils";
import { MOON_PHASES, type MoonDetails, type MoonEclipse, type MoonPhaseEvent } from "@/types/moon";

const DAY = 86_400_000;
const CACHE_MS = 5 * 60_000;
const cache = new ByteLruCache<{ value: MoonDetails; expiresAt: number }>(
  256 * 1024,
  (entry) => Buffer.byteLength(JSON.stringify(entry)),
  64,
);

export function getMoonDayWindow(date: string, timeZone: string) {
  if (!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(date) || !timeZone || timeZone.length > 100) return null;
  const noon = solarLocalTime(`${date}T12:00`, timeZone);
  if (noon === null) return null;
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const localDate = (stamp: number) => {
    const parts = formatter.formatToParts(stamp);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
  // Find actual calendar boundaries, including DST transitions at midnight.
  function boundary(low: number, high: number, after: boolean) {
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (after ? localDate(middle) > date : localDate(middle) >= date) high = middle;
      else low = middle;
    }
    return high;
  }
  return { noon, start: boundary(noon - 1.5 * DAY, noon, false), end: boundary(noon, noon + 1.5 * DAY, true) };
}

function requiredPhase(angle: number, time: Date, days: number) {
  const result = SearchMoonPhase(angle, time, days);
  if (!result) throw new Error("Moon phase is unavailable.");
  return result.date;
}

export function calculateMoonDetails(date: string, timeZone: string, now = new Date()): MoonDetails {
  const window = getMoonDayWindow(date, timeZone);
  if (!window || !Number.isFinite(now.getTime())) throw new Error("Invalid moon date or time zone.");
  const isCurrentDay = now.getTime() >= window.start && now.getTime() < window.end;
  const reference = isCurrentDay ? now : new Date(window.noon);
  const previousNew = requiredPhase(0, reference, -40);
  const nextNew = requiredPhase(0, reference, 40);
  const illumination = Illumination(Body.Moon, reference);
  const events: MoonPhaseEvent[] = MOON_PHASES.map((phase, index) => ({
    phase,
    time: requiredPhase(index * 45, new Date(window.start), 40).toISOString(),
  })).sort((a, b) => a.time.localeCompare(b.time));
  const phaseOnDate =
    events.find(
      (event) =>
        ["new", "firstQuarter", "full", "lastQuarter"].includes(event.phase) && Date.parse(event.time) < window.end,
    ) ?? null;
  const lunar = SearchLunarEclipse(reference);
  const solar = SearchGlobalSolarEclipse(reference);
  const eclipse = (body: MoonEclipse["body"], kind: string, peak: Date): MoonEclipse => {
    if (!["penumbral", "partial", "annular", "total"].includes(kind)) throw new Error("Invalid eclipse kind.");
    return { body, kind: kind as MoonEclipse["kind"], peak: peak.toISOString() };
  };
  return {
    date,
    timeZone,
    referenceTime: reference.toISOString(),
    isCurrentDay,
    phaseAngle: MoonPhase(reference),
    illumination: illumination.phase_fraction,
    ageDays: (reference.getTime() - previousNew.getTime()) / DAY,
    cycleLengthDays: (nextNew.getTime() - previousNew.getTime()) / DAY,
    distanceKm: illumination.geo_dist * KM_PER_AU,
    zodiacIndex: Math.floor(EclipticGeoMoon(reference).lon / 30),
    nextNewMoon: nextNew.toISOString(),
    phaseOnDate,
    upcomingPhases: events.filter((event) => Date.parse(event.time) >= reference.getTime()).slice(0, 4),
    eclipses: [eclipse("moon", lunar.kind, lunar.peak.date), eclipse("sun", solar.kind, solar.peak.date)].sort((a, b) =>
      a.peak.localeCompare(b.peak),
    ),
  };
}

export function getServerMoonDetails(date: string, timeZone: string, now = new Date()) {
  const key = `${date}:${timeZone}`;
  const isCurrentDay = getCurrentForecastDate({ now, timeZone }) === date;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now.getTime() && cached.value.isCurrentDay === isCurrentDay) return cached.value;
  const value = calculateMoonDetails(date, timeZone, now);
  cache.set(key, { value, expiresAt: now.getTime() + CACHE_MS });
  return value;
}
