import { createResourceSnapshot } from "@/lib/data-freshness";
import type { ResourceSnapshot } from "@/types/data-freshness";
import type {
  LightningDataset,
  RadarDataset,
  RadarProductId,
  SatelliteDataset,
  SatelliteProductId,
} from "@/types/weather-map";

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
