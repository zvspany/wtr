import { locateSynopStations, type LocatedSynopStation } from "@/lib/location-utils";
import { readLimitedBytes, isRecord } from "@/lib/request-validation";
import { isCloudObservationFresh, parseSynopCloudBulletin } from "@/lib/synop-clouds";
import { normalizeSynopStation, toNumber } from "@/lib/weather-utils";
import type { StationCloudObservation, SynopCloudReport } from "@/types/cloud-observation";
import type { MeteoStationPosition, SynopStation } from "@/types/imgw";

const BULLETINS = ["smpl20.sowr", "smpl30.sowr", "sipl20.sowr", "sipl30.sowr"] as const;
const CACHE_MS = 5 * 60 * 1000;
const MAX_STATION_DISTANCE_KM = 150;
const MAX_SNAPSHOT_BYTES = 128 * 1024;
interface CloudSnapshot {
  reports: SynopCloudReport[];
  stations: LocatedSynopStation[];
  expiresAt: number;
}
// One bounded snapshot (at most 100 reports and 100 stations), shared across
// locations. Concurrent requests reuse the same upstream work.
let cached: CloudSnapshot | null = null;
let pending: Promise<CloudSnapshot> | null = null;
let retryAfter = 0;

async function fetchBulletin(name: (typeof BULLETINS)[number]) {
  const response = await fetch(`https://tgftp.nws.noaa.gov/data/raw/${name.slice(0, 2)}/${name}..txt`, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("SYNOP collective is unavailable.");
  const modified = response.headers.get("last-modified");
  if (!modified) throw new Error("SYNOP collective has no date anchor.");
  const text = (await readLimitedBytes(response, 32_768)).toString("utf8");
  return parseSynopCloudBulletin(text, modified);
}

async function readCatalog(resource: "synop" | "meteo") {
  const response = await fetch(`https://danepubliczne.imgw.pl/api/data/${resource}`, {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(8_000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Station catalog is unavailable.");
  const data: unknown = JSON.parse((await readLimitedBytes(response, 2 * 1024 * 1024)).toString("utf8"));
  if (!Array.isArray(data)) throw new Error("Invalid station catalog.");
  return data;
}

async function fetchStations() {
  const [synop, meteo] = await Promise.all([readCatalog("synop"), readCatalog("meteo")]);
  const stations = synop.flatMap<SynopStation>((row) => {
    if (
      !isRecord(row) ||
      typeof row.id_stacji !== "string" ||
      !/^12\d{3}$/.test(row.id_stacji) ||
      typeof row.stacja !== "string" ||
      row.stacja.length > 80
    )
      return [];
    const station = normalizeSynopStation({ id_stacji: row.id_stacji, stacja: row.stacja });
    return station ? [station] : [];
  });
  const positions = meteo.flatMap<MeteoStationPosition>((row) => {
    if (!isRecord(row) || typeof row.nazwa_stacji !== "string") return [];
    const latitude = toNumber(row.lat);
    const longitude = toNumber(row.lon);
    return latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? [{ name: row.nazwa_stacji, latitude, longitude }]
      : [];
  });
  return locateSynopStations(stations, positions).slice(0, 100);
}

async function loadSnapshot(): Promise<CloudSnapshot> {
  const [stations, results] = await Promise.all([fetchStations(), Promise.allSettled(BULLETINS.map(fetchBulletin))]);
  const available = results.filter((result) => result.status === "fulfilled");
  if (!available.length) throw new Error("Cloud observations are unavailable.");
  const reports = available.flatMap((result) => result.value);
  const newest = new Map<string, SynopCloudReport>();
  for (const report of reports) {
    if (!newest.has(report.stationId) || report.measuredAt > newest.get(report.stationId)!.measuredAt)
      newest.set(report.stationId, report);
  }
  const snapshot = { reports: [...newest.values()].slice(0, 100), stations, expiresAt: Date.now() + CACHE_MS };
  if (Buffer.byteLength(JSON.stringify(snapshot)) > MAX_SNAPSHOT_BYTES)
    throw new Error("Cloud snapshot exceeds byte limit.");
  return snapshot;
}

async function getSnapshot() {
  if (cached && cached.expiresAt > Date.now()) return cached;
  if (retryAfter > Date.now()) throw new Error("Cloud observations are temporarily unavailable.");
  if (!pending)
    pending = loadSnapshot()
      .then((value) => (cached = value))
      .catch(() => {
        retryAfter = Date.now() + 30_000;
        throw new Error("Cloud observations are unavailable.");
      })
      .finally(() => {
        pending = null;
      });
  return pending;
}

export async function fetchServerCloudObservation(
  latitude: number,
  longitude: number,
): Promise<StationCloudObservation | null> {
  const snapshot = await getSnapshot();
  const stationById = new Map(snapshot.stations.map((station) => [station.id, station]));
  let nearest: StationCloudObservation | null = null;
  for (const report of snapshot.reports) {
    if (!isCloudObservationFresh(report.measuredAt)) continue;
    const station = stationById.get(report.stationId);
    if (!station) continue;
    const radians = (degrees: number) => (degrees * Math.PI) / 180;
    const a =
      Math.sin(radians(station.latitude - latitude) / 2) ** 2 +
      Math.cos(radians(latitude)) *
        Math.cos(radians(station.latitude)) *
        Math.sin(radians(station.longitude - longitude) / 2) ** 2;
    const distanceKm = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
    if (distanceKm > MAX_STATION_DISTANCE_KM || (nearest && nearest.distanceKm <= distanceKm)) continue;
    nearest = { ...report, stationName: station.name, distanceKm, source: "SYNOP", distributor: "NOAA/NWS" };
  }
  return nearest;
}
