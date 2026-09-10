import { parseWarningAreaGeometry } from "@/lib/weather-warning-map";
import type { WarningAreaGeometryDataset, WarningMapProductId } from "@/types/weather-map";

const WARNING_AREA_URLS = {
  meteo: "https://meteo.imgw.pl/dyn/data/out1proc.json?v=1.2",
  hydro: "https://meteo.imgw.pl/dyn/data/zlew.json?v=1.38",
} as const;

export async function fetchWarningAreaGeometry(
  kind: WarningMapProductId,
  signal?: AbortSignal,
): Promise<WarningAreaGeometryDataset> {
  const response = await fetch(WARNING_AREA_URLS[kind], {
    headers: { Accept: "application/geo+json, application/json;q=0.9" },
    next: { revalidate: 86_400 },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`IMGW warning geometry returned ${response.status}.`);
  return parseWarningAreaGeometry(await response.json(), kind);
}
