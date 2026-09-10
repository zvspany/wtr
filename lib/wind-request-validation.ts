import { InvalidRequestError } from "@/lib/request-validation";
import { selectWindGridStride } from "@/lib/weather-map-wind";
import type { ResolvedWindModelId, WeatherMapBounds } from "@/types/weather-map";

export const MAX_WIND_POINTS = 40_000;
export const MAX_WIND_SOURCE_POINTS = 100_000;
export const MAX_WIND_FIELD_BYTES = 512 * 1024;

export function assertWindGrid(cols: number, rows: number, maximum = MAX_WIND_POINTS) {
  if (!Number.isSafeInteger(cols) || !Number.isSafeInteger(rows) || cols < 1 || rows < 1 || cols * rows > maximum) {
    throw new InvalidRequestError("Wind grid exceeds the point limit.");
  }
}

export function validateWindFieldRequest(
  model: ResolvedWindModelId,
  run: string,
  timestamp: string,
  bounds: WeatherMapBounds,
  requestedStride?: number,
) {
  const invalid = () => {
    throw new InvalidRequestError("Invalid or excessive wind field request.");
  };
  if (model !== "icon-eu" && model !== "gfs") invalid();
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:00:00(?:\.000)?Z$/;
  if (
    !iso.test(run) ||
    !iso.test(timestamp) ||
    !Number.isFinite(Date.parse(run)) ||
    !Number.isFinite(Date.parse(timestamp))
  )
    invalid();
  if (
    new Date(run).toISOString() !== run.replace(/(?<!\.000)Z$/, ".000Z") ||
    new Date(timestamp).toISOString() !== timestamp.replace(/(?<!\.000)Z$/, ".000Z")
  )
    invalid();
  const runTime = Date.parse(run);
  const lead = (Date.parse(timestamp) - runTime) / 3_600_000;
  if (
    runTime < Date.now() - 7 * 86_400_000 ||
    runTime > Date.now() + 3_600_000 ||
    lead < 0 ||
    lead > 120 ||
    !Number.isInteger(lead)
  )
    invalid();
  if (model === "gfs" && (new Date(runTime).getUTCHours() % 6 !== 0 || lead % 3 !== 0 || requestedStride !== undefined))
    invalid();
  const [[south, west], [north, east]] = bounds;
  if (
    ![south, west, north, east].every(Number.isFinite) ||
    south < -85 ||
    north > 85 ||
    south >= north ||
    west < -540 ||
    east > 540 ||
    west >= east ||
    north - south > 55 ||
    east - west > 90
  )
    invalid();
  if (
    requestedStride !== undefined &&
    (!Number.isInteger(requestedStride) || requestedStride < 1 || requestedStride > 16)
  )
    invalid();
  const step = model === "icon-eu" ? 0.0625 : 0.25;
  const cols = Math.round((east - west) / step) + 1;
  const rows = Math.round((north - south) / step) + 1;
  // ICON clients request native chunks, including stride=1 on close views.
  assertWindGrid(cols, rows, model === "icon-eu" ? MAX_WIND_POINTS : MAX_WIND_SOURCE_POINTS);
  const stride = requestedStride ?? selectWindGridStride(cols, rows);
  assertWindGrid(Math.ceil(cols / stride), Math.ceil(rows / stride));
}

export function parseWindBounds(value: string | null): WeatherMapBounds | null {
  if (!value || value.length > 100) return null;
  const parts = value.split(",");
  if (parts.length !== 4 || parts.some((part) => !/^-?\d+(?:\.\d+)?$/.test(part))) return null;
  const [south, west, north, east] = parts.map(Number);
  return [
    [south, west],
    [north, east],
  ];
}
