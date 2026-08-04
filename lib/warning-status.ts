import type { WeatherWarning } from "@/types/imgw";

export function getWarningTimestamp(value: string | null) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function isWarningActive(warning: WeatherWarning, now: number) {
  const validFrom = getWarningTimestamp(warning.validFrom);
  return validFrom === null || validFrom <= now;
}

export function isWarningUnexpired(warning: WeatherWarning, now: number) {
  const validTo = getWarningTimestamp(warning.validTo);
  return validTo === null || validTo > now;
}
