import { createResourceSnapshot } from "@/lib/data-freshness";
import type { ResourceSnapshot } from "@/types/data-freshness";
import type {
  LightningDataset,
  RadarDataset,
  RadarProductId,
  SatelliteDataset,
  SatelliteProductId,
  TemperatureDataset,
  TemperatureModelId,
  TemperaturePointResponse,
  EncodedWindField,
  ResolvedWindModelId,
  WeatherMapBounds,
  WindDataset,
  WindField,
  WindModelId,
  WarningAreaGeometryDataset,
  WarningMapProductId,
} from "@/types/weather-map";
import { decodeWindField } from "@/lib/weather-map-wind";

export async function fetchTemperatureDataset(
  model: TemperatureModelId,
  coordinates: [number, number] | null,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<TemperatureDataset>> {
  const parameters = new URLSearchParams({ model });
  if (coordinates) {
    parameters.set("latitude", coordinates[0].toString());
    parameters.set("longitude", coordinates[1].toString());
  }
  const response = await fetch(`/api/map/temperature?${parameters}`, { signal });
  if (!response.ok) throw new Error("Unable to load IMGW temperature map.");
  return createResourceSnapshot(response, (await response.json()) as TemperatureDataset);
}

export async function fetchTemperaturePoint(
  model: Exclude<TemperatureModelId, "auto">,
  latitude: number,
  longitude: number,
  timestamp: string,
  signal?: AbortSignal,
): Promise<TemperaturePointResponse> {
  const parameters = new URLSearchParams({
    model,
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    timestamp,
  });
  const response = await fetch(`/api/map/temperature/point?${parameters}`, { signal });
  if (!response.ok) throw new Error("Unable to load the point temperature forecast.");
  return (await response.json()) as TemperaturePointResponse;
}

export async function fetchWindDataset(
  model: WindModelId,
  coordinates: [number, number] | null,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<WindDataset>> {
  const parameters = new URLSearchParams({ model });
  if (coordinates) {
    parameters.set("latitude", coordinates[0].toString());
    parameters.set("longitude", coordinates[1].toString());
  }
  const response = await fetch(`/api/map/wind?${parameters}`, { signal });
  if (!response.ok) throw new Error("Unable to load wind forecast frames.");
  return createResourceSnapshot(response, (await response.json()) as WindDataset);
}

export async function fetchWindField(
  model: ResolvedWindModelId,
  runTimestamp: string,
  timestamp: string,
  bounds: WeatherMapBounds,
  stride?: number,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<WindField>> {
  const parameters = new URLSearchParams({
    model,
    run: runTimestamp,
    timestamp,
    bounds: `${bounds[0][0]},${bounds[0][1]},${bounds[1][0]},${bounds[1][1]}`,
  });
  if (stride) parameters.set("stride", stride.toString());
  const response = await fetch(`/api/map/wind/field?${parameters}`, { signal });
  if (!response.ok) throw new Error("Unable to load the selected wind field.");
  return createResourceSnapshot(response, decodeWindField((await response.json()) as EncodedWindField));
}

export async function fetchRadarDataset(
  product: RadarProductId,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<RadarDataset>> {
  const response = await fetch(`/api/map/radar?product=${product}`, { signal });
  if (!response.ok) throw new Error("Unable to load IMGW radar data.");
  return createResourceSnapshot(response, (await response.json()) as RadarDataset);
}

export async function fetchSatelliteDataset(
  product: SatelliteProductId,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<SatelliteDataset>> {
  const response = await fetch(`/api/map/satellite?product=${product}`, { signal });
  if (!response.ok) throw new Error("Unable to load IMGW satellite data.");
  return createResourceSnapshot(response, (await response.json()) as SatelliteDataset);
}

export async function fetchLightningDataset(signal?: AbortSignal): Promise<ResourceSnapshot<LightningDataset>> {
  const response = await fetch("/api/map/lightning", { signal });
  if (!response.ok) throw new Error("Unable to load IMGW lightning data.");
  return createResourceSnapshot(response, (await response.json()) as LightningDataset);
}

export async function fetchWarningAreaGeometry(
  kind: WarningMapProductId,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<WarningAreaGeometryDataset>> {
  const response = await fetch(`/api/map/warning-areas?kind=${kind}`, { signal });
  if (!response.ok) throw new Error("Unable to load IMGW warning geometry.");
  return createResourceSnapshot(response, (await response.json()) as WarningAreaGeometryDataset);
}
