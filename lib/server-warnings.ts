import { normalizeWarning } from "@/lib/weather-utils";
import { isImgwNoProductsResponse, readImgwResponseBody } from "@/lib/imgw-empty-response";
import type { RawWarning, WeatherWarning } from "@/types/imgw";

const IMGW_WARNINGS_URLS = {
  meteo: "https://danepubliczne.imgw.pl/api/data/warningsmeteo",
  hydro: "https://danepubliczne.imgw.pl/api/data/warningshydro",
} as const;
const USER_AGENT = "wtr./1.0 (weather data service)";

export async function fetchWarningsByKind(kind: "meteo" | "hydro", signal?: AbortSignal): Promise<WeatherWarning[]> {
  const response = await fetch(IMGW_WARNINGS_URLS[kind], {
    headers: { accept: "application/json", "user-agent": USER_AGENT },
    next: { revalidate: 300 },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const details = await readImgwResponseBody(response);
    if (response.status === 404 && isImgwNoProductsResponse(details.json)) return [];
    throw new Error(
      `Unable to load IMGW ${kind} warnings: ${response.status}${details.text ? ` ${details.text.slice(0, 240)}` : ""}`,
    );
  }
  const rows = (await response.json()) as RawWarning[];
  return Array.isArray(rows) ? rows.map((warning, index) => normalizeWarning(warning, kind, index)) : [];
}

export function fetchMeteoWarnings(signal?: AbortSignal) {
  return fetchWarningsByKind("meteo", signal);
}
