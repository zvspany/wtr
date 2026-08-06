"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchForecast } from "@/lib/forecast-api";
import { QUERY_GC_TIME } from "@/lib/constants";
import type { WeatherRegion } from "@/types/weather-region";

const FORECAST_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

export function useForecast(latitude?: number, longitude?: number, region: WeatherRegion = "PL") {
  const query = useQuery({
    queryKey: ["forecast", region, latitude, longitude],
    queryFn: ({ signal }) => fetchForecast(latitude as number, longitude as number, region, signal),
    enabled: Number.isFinite(latitude) && Number.isFinite(longitude),
    staleTime: FORECAST_REFRESH_INTERVAL_MS,
    refetchInterval: FORECAST_REFRESH_INTERVAL_MS,
    gcTime: QUERY_GC_TIME,
    retry: 2,
  });
  return {
    ...query,
    data: query.data?.data,
    fetchedAt: query.data?.fetchedAt ?? null,
    responseSource: query.data?.responseSource ?? null,
  };
}
