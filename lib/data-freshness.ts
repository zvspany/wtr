import type { ResourceSnapshot, WeatherResponseSource } from "@/types/data-freshness";

const FETCHED_AT_HEADER = "x-wtr-fetched-at";
const RESPONSE_SOURCE_HEADER = "x-wtr-response-source";

function normalizeTimestamp(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeResponseSource(value: string | null): WeatherResponseSource {
  return value === "cache" ? "cache" : "network";
}

export function getResponseFreshness(response: Response) {
  return {
    fetchedAt: normalizeTimestamp(response.headers.get(FETCHED_AT_HEADER) ?? response.headers.get("date")),
    responseSource: normalizeResponseSource(response.headers.get(RESPONSE_SOURCE_HEADER)),
  };
}

export function createResourceSnapshot<T>(response: Response, data: T): ResourceSnapshot<T> {
  return { data, ...getResponseFreshness(response) };
}

export function getOldestFetchedAt(values: Array<string | null>) {
  const timestamps = values.flatMap((value) => {
    if (!value) return [];
    const timestamp = new Date(value).getTime();
    return Number.isNaN(timestamp) ? [] : [timestamp];
  });
  return timestamps.length ? new Date(Math.min(...timestamps)).toISOString() : null;
}
