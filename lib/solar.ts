import type { DailyForecast } from "@/types/forecast";

const MINUTE = 60_000;
const DAY = 86_400_000;
const RAD = Math.PI / 180;

export interface SolarLocation {
  latitude: number;
  longitude: number;
  timeZone: string;
}

function dateStamp(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const stamp = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date ? stamp : null;
}

function localFormatter(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function wallTime(stamp: number, formatter: Intl.DateTimeFormat) {
  const parts = formatter.formatToParts(stamp);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
}

// Resolve the location's wall clock, never the browser's time zone. Reject nonexistent DST times.
export function solarLocalTime(value: string | null, timeZone: string): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::00)?$/.test(value)) return null;
  const date = dateStamp(value.slice(0, 10));
  const hour = Number(value.slice(11, 13));
  const minute = Number(value.slice(14, 16));
  if (date === null || hour > 23 || minute > 59) return null;
  try {
    const formatter = localFormatter(timeZone);
    const target = date + (hour * 60 + minute) * MINUTE;
    let stamp = target;
    for (let i = 0; i < 4; i++) stamp += target - wallTime(stamp, formatter);
    return wallTime(stamp, formatter) === target ? stamp : null;
  } catch {
    return null;
  }
}

// Solar declination and equation of time follow the Meeus equations used by NOAA:
// https://gml.noaa.gov/grad/solcalc/calcdetails.html and solcalc/main.js.
// Estimates assume a level horizon; they are not observations or a cloud forecast.
function solarPosition(stamp: number) {
  const centuries = (stamp / DAY + 2440587.5 - 2451545) / 36525;
  const meanLongitude = (280.46646 + centuries * (36000.76983 + 0.0003032 * centuries)) * RAD;
  const anomaly = (357.52911 + centuries * (35999.05029 - 0.0001537 * centuries)) * RAD;
  const eccentricity = 0.016708634 - centuries * (0.000042037 + 0.0000001267 * centuries);
  const center =
    Math.sin(anomaly) * (1.914602 - centuries * (0.004817 + 0.000014 * centuries)) +
    Math.sin(2 * anomaly) * (0.019993 - 0.000101 * centuries) +
    Math.sin(3 * anomaly) * 0.000289;
  const omega = (125.04 - 1934.136 * centuries) * RAD;
  const apparentLongitude = meanLongitude + (center - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;
  const seconds = 21.448 - centuries * (46.815 + centuries * (0.00059 - 0.001813 * centuries));
  const obliquity = (23 + (26 + seconds / 60) / 60 + 0.00256 * Math.cos(omega)) * RAD;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude));
  const y = Math.tan(obliquity / 2) ** 2;
  const equation =
    (4 / RAD) *
    (y * Math.sin(2 * meanLongitude) -
      2 * eccentricity * Math.sin(anomaly) +
      4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * meanLongitude) -
      0.5 * y * y * Math.sin(4 * meanLongitude) -
      1.25 * eccentricity * eccentricity * Math.sin(2 * anomaly));
  return { equation, declination };
}

function hourAngle(latitude: number, declination: number, altitude: number) {
  const lat = latitude * RAD;
  return (Math.sin(altitude * RAD) - Math.sin(lat) * Math.sin(declination)) / (Math.cos(lat) * Math.cos(declination));
}

function dayLength(stamp: number, latitude: number) {
  const cosine = hourAngle(latitude, solarPosition(stamp).declination, -0.833);
  return (Math.acos(Math.max(-1, Math.min(1, cosine))) / RAD) * 8 * MINUTE;
}

export function getSolarYearRange(year: number, latitude: number) {
  if (!Number.isInteger(year) || year < 1900 || year > 2200 || !Number.isFinite(latitude) || Math.abs(latitude) > 90)
    return null;
  let shortest = DAY;
  let longest = 0;
  for (let stamp = Date.UTC(year, 0, 1, 12); stamp < Date.UTC(year + 1, 0, 1); stamp += DAY) {
    const length = dayLength(stamp, latitude);
    shortest = Math.min(shortest, length);
    longest = Math.max(longest, length);
  }
  return { shortest, longest };
}

export function getSolarDetails(day: Pick<DailyForecast, "date" | "sunrise" | "sunset">, location: SolarLocation) {
  const { latitude, longitude, timeZone } = location;
  const midnight = dateStamp(day.date);
  const localNoon = solarLocalTime(`${day.date}T12:00`, timeZone);
  if (
    midnight === null ||
    localNoon === null ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    return null;

  let noon = midnight + (720 - 4 * longitude - solarPosition(localNoon).equation) * MINUTE;
  // The local calendar date can differ from UTC near the international date line.
  noon += Math.round((localNoon - noon) / DAY) * DAY;
  const cycleMidnight = noon - (720 - 4 * longitude - solarPosition(localNoon).equation) * MINUTE;
  function crossing(altitude: number, evening: boolean) {
    let stamp = noon;
    for (let i = 0; i < 4; i++) {
      const { equation, declination } = solarPosition(stamp);
      const cosine = hourAngle(latitude, declination, altitude);
      if (cosine < -1 || cosine > 1) return null;
      const angle = Math.acos(cosine) / RAD;
      stamp = cycleMidnight + (720 - 4 * longitude - equation + (evening ? 4 : -4) * angle) * MINUTE;
    }
    return stamp;
  }

  const cosine = hourAngle(latitude, solarPosition(noon).declination, -0.833);
  const polar = cosine < -1 ? "day" : cosine > 1 ? "night" : null;
  const sourceRise = day.sunrise?.startsWith(`${day.date}T`) ? solarLocalTime(day.sunrise, timeZone) : null;
  const sourceSet = day.sunset?.startsWith(`${day.date}T`) ? solarLocalTime(day.sunset, timeZone) : null;
  // Open-Meteo may return midnight placeholders during polar day/night.
  const validPair = !polar && sourceRise !== null && sourceSet !== null && sourceSet > sourceRise;
  const invalidPair = sourceRise !== null && sourceSet !== null && sourceSet <= sourceRise;
  const sunrise = polar || invalidPair ? null : sourceRise;
  const sunset = polar || invalidPair ? null : sourceSet;
  const dawn = crossing(-6, false);
  const dusk = crossing(-6, true);
  const goldenEnd = crossing(6, false);
  const goldenStart = crossing(6, true);
  const interval = (start: number | null, end: number | null) =>
    start !== null && end !== null && end > start ? { start, end } : null;
  const calculatedLength = dayLength(noon, latitude);
  return {
    sunrise,
    sunset,
    polar,
    duration: polar === "day" ? DAY : polar === "night" ? 0 : validPair ? sourceSet - sourceRise : null,
    calculatedLength,
    change: calculatedLength - dayLength(noon - DAY, latitude),
    goldenMorning: interval(sunrise, goldenEnd),
    goldenEvening: interval(goldenStart, sunset),
    blueMorning: interval(dawn, sunrise),
    blueEvening: interval(sunset, dusk),
    lastLight: dusk,
  };
}

export function getSolarProgress(
  date: string,
  timeZone: string,
  solar: NonNullable<ReturnType<typeof getSolarDetails>>,
  now: number,
) {
  const parts = localFormatter(timeZone).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  if (`${part("year")}-${part("month")}-${part("day")}` !== date) return null;
  const { sunrise, sunset, polar } = solar;
  if (polar) return { percent: null, isDay: polar === "day", remaining: null, until: null };
  if (sunrise === null || sunset === null) return null;
  return {
    percent: Math.max(0, Math.min(100, ((now - sunrise) / (sunset - sunrise)) * 100)),
    isDay: now >= sunrise && now < sunset,
    remaining: now < sunrise ? sunrise - now : now < sunset ? sunset - now : null,
    until: now < sunrise ? "sunrise" : now < sunset ? "sunset" : null,
  };
}
