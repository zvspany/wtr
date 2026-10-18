import type { SynopCloudReport } from "@/types/cloud-observation";

export const CLOUD_OBSERVATION_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;

// WMO 1600: height above the station, not above sea level. Code 9 also
// represents no clouds; only display it as a height when N reports clouds.
export const CLOUD_BASE_RANGES = [
  [0, 50],
  [50, 100],
  [100, 200],
  [200, 300],
  [300, 600],
  [600, 1000],
  [1000, 1500],
  [1500, 2000],
  [2000, 2500],
  [2500, null],
] as const;

export function isCloudObservationFresh(measuredAt: string, now = Date.now()) {
  const age = now - Date.parse(measuredAt);
  return Number.isFinite(age) && age >= -FUTURE_TOLERANCE_MS && age <= CLOUD_OBSERVATION_MAX_AGE_MS;
}

function resolveReportDate(day: number, hour: number, reference: Date) {
  if (day < 1 || day > 31 || hour > 23) return null;
  const candidates = [-1, 0, 1].flatMap((offset) => {
    const date = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() + offset, day, hour));
    return date.getUTCDate() === day ? [date] : [];
  });
  candidates.sort((a, b) => Math.abs(a.getTime() - reference.getTime()) - Math.abs(b.getTime() - reference.getTime()));
  const nearest = candidates[0];
  return nearest && Math.abs(nearest.getTime() - reference.getTime()) <= 24 * 60 * 60 * 1000
    ? nearest.toISOString()
    : null;
}

function digit(value: string | undefined) {
  return value && /^\d$/.test(value) ? Number(value) : null;
}

export function parseSynopCloudBulletin(text: string, lastModified: string): SynopCloudReport[] {
  const reference = new Date(lastModified);
  if (!Number.isFinite(reference.getTime()) || text.length > 32_768) return [];
  // Restrict the decoder to the Polish land-station collectives we fetch.
  if (!/\bS[IM]PL(?:20|30) SOWR \d{6}\b/.test(text)) return [];
  const header = /\bAAXX (\d{2})(\d{2})[0134]\b/.exec(text);
  if (!header) return [];
  const measuredAt = resolveReportDate(Number(header[1]), Number(header[2]), reference);
  if (!measuredAt) return [];
  return text
    .slice(header.index + header[0].length)
    .split("=")
    .slice(0, 100)
    .flatMap((record) => {
      const groups = record.trim().split(/\s+/);
      if (
        !/^12\d{3}$/.test(groups[0] ?? "") ||
        !/^[0-4][1-7][\d/]{3}$/.test(groups[1] ?? "") ||
        !/^[\d/]{5}$/.test(groups[2] ?? "")
      )
        return [];
      // Automatic stations' h codes have ambiguous sensor-limit meanings.
      // Only decode manual reports (iX = 1, 2, 3) for this observation card.
      if (!/^[123]$/.test(groups[1][1])) return [];
      const sectionEnd = groups.findIndex((group, index) => index > 2 && /^(?:222[\d/]{2}|333|444|555)$/.test(group));
      const mainSection = groups.slice(3, sectionEnd === -1 ? undefined : sectionEnd);
      const cloudGroup = mainSection.find((group) => /^8[0-8/][0-9/]{3}$/.test(group));
      const total = digit(groups[2][0]);
      const cloudCoverOctas = total !== null && total <= 8 ? total : null;
      const skyObscured = total === 9;
      const reportedBase = digit(groups[1][2]);
      const baseCode = cloudCoverOctas !== null && cloudCoverOctas > 0 && !skyObscured ? reportedBase : null;
      const lowType = digit(cloudGroup?.[2]);
      const middleType = digit(cloudGroup?.[3]);
      const highType = digit(cloudGroup?.[4]);
      if (
        baseCode === null &&
        !skyObscured &&
        cloudCoverOctas !== 0 &&
        lowType === null &&
        middleType === null &&
        highType === null
      )
        return [];
      return [
        { stationId: groups[0], measuredAt, cloudCoverOctas, skyObscured, baseCode, lowType, middleType, highType },
      ];
    });
}
