import { createResourceSnapshot } from "@/lib/data-freshness";
import type { ResourceSnapshot } from "@/types/data-freshness";
import type { RadarDataset, RadarProductId } from "@/types/weather-map";

export async function fetchRadarDataset(
  product: RadarProductId,
  signal?: AbortSignal,
): Promise<ResourceSnapshot<RadarDataset>> {
  const response = await fetch(`/api/map/radar?product=${product}`, { signal });
  if (!response.ok) throw new Error("Unable to load IMGW radar data.");
  return createResourceSnapshot(response, (await response.json()) as RadarDataset);
}
