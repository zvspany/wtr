import { createResourceSnapshot, getOldestFetchedAt } from "@/lib/data-freshness";
import {
  normalizeHydroStation,
  normalizeMeteoObservation,
  normalizeSynopStation,
  normalizeWarning,
} from "@/lib/weather-utils";
import type { ResourceSnapshot } from "@/types/data-freshness";
import type {
  HydroStation,
  MeteoObservation,
  MeteoStationPosition,
  RawHydroStation,
  RawMeteoStation,
  RawSynopStation,
  RawWarning,
  SynopStation,
  WeatherWarning,
  WarningKind,
} from "@/types/imgw";
import type { PointWarningsResponse, WarningMapProductId } from "@/types/weather-map";

async function getJsonResource<T>(path: string, signal?: AbortSignal): Promise<ResourceSnapshot<T>> {
  const response = await fetch(`/api/imgw/${path}`, { signal });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(details || `IMGW API zwróciło status ${response.status}.`);
  }
  return createResourceSnapshot(response, (await response.json()) as T);
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  return (await getJsonResource<T>(path, signal)).data;
}

export async function fetchSynopStations(signal?: AbortSignal): Promise<SynopStation[]> {
  const rows = await getJson<RawSynopStation[]>("synop", signal);
  return rows.map(normalizeSynopStation).filter((station): station is SynopStation => station !== null);
}

export async function fetchSynopStation(id: string, signal?: AbortSignal): Promise<SynopStation> {
  const row = await getJson<RawSynopStation>(`synop/id/${encodeURIComponent(id)}`, signal);
  const station = normalizeSynopStation(row);
  if (!station) throw new Error("IMGW zwróciło niekompletne dane stacji.");
  return station;
}

export async function fetchHydroStations(signal?: AbortSignal): Promise<ResourceSnapshot<HydroStation[]>> {
  const snapshot = await getJsonResource<RawHydroStation[]>("hydro", signal);
  return {
    ...snapshot,
    data: snapshot.data.map(normalizeHydroStation).filter((station): station is HydroStation => station !== null),
  };
}

export async function fetchMeteoObservationsResource(
  signal?: AbortSignal,
): Promise<ResourceSnapshot<MeteoObservation[]>> {
  const snapshot = await getJsonResource<RawMeteoStation[]>("meteo", signal);
  return {
    ...snapshot,
    data: snapshot.data
      .map(normalizeMeteoObservation)
      .filter((observation): observation is MeteoObservation => observation !== null),
  };
}

export async function fetchMeteoObservations(signal?: AbortSignal): Promise<MeteoObservation[]> {
  return (await fetchMeteoObservationsResource(signal)).data;
}

export async function fetchMeteoStationPositions(signal?: AbortSignal): Promise<MeteoStationPosition[]> {
  return (await fetchMeteoObservations(signal)).map(({ name, latitude, longitude }) => ({
    name,
    latitude,
    longitude,
  }));
}

async function fetchWarningsByKind(
  kind: WarningKind,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<WeatherWarning[]>> {
  const snapshot = await getJsonResource<RawWarning[]>(kind === "meteo" ? "warningsmeteo" : "warningshydro", signal);
  return {
    ...snapshot,
    data: Array.isArray(snapshot.data)
      ? snapshot.data.map((warning, index) => normalizeWarning(warning, kind, index))
      : [],
  };
}

function compareWarnings(a: WeatherWarning, b: WeatherWarning) {
  if (a.kind !== b.kind) return a.kind === "meteo" ? -1 : 1;
  return (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "");
}

export async function fetchWarnings(signal?: AbortSignal): Promise<ResourceSnapshot<WeatherWarning[]>> {
  const results = await Promise.allSettled([
    fetchWarningsByKind("meteo", signal),
    fetchWarningsByKind("hydro", signal),
  ]);
  const snapshots = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const warnings = snapshots.flatMap((snapshot) => snapshot.data);
  if (results.every((result) => result.status === "rejected")) {
    throw new Error("Nie udało się pobrać ostrzeżeń IMGW.");
  }
  return {
    data: warnings.sort(compareWarnings),
    fetchedAt: getOldestFetchedAt(snapshots.map((snapshot) => snapshot.fetchedAt)),
    responseSource: snapshots.some((snapshot) => snapshot.responseSource === "cache") ? "cache" : "network",
  };
}

export async function fetchPointWarnings(
  kind: WarningMapProductId,
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<PointWarningsResponse>> {
  const searchParams = new URLSearchParams({
    kind,
    latitude: latitude.toString(),
    longitude: longitude.toString(),
  });
  const response = await fetch(`/api/warnings/point?${searchParams}`, { signal });
  if (!response.ok) throw new Error("Nie udało się ustalić ostrzeżeń dla lokalizacji.");
  return createResourceSnapshot(response, (await response.json()) as PointWarningsResponse);
}
