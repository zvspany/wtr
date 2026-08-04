"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchCurrentWeather } from "@/lib/imgw-current-api";
import { QUERY_GC_TIME } from "@/lib/constants";
import type { WeatherRegion } from "@/types/weather-region";

const CURRENT_WEATHER_STALE_TIME = 2 * 60 * 1000;

export function useCurrentWeather(latitude?: number, longitude?: number, region: WeatherRegion = "PL") {
  const query = useQuery({
    queryKey: ["current-weather", region, latitude, longitude],
    queryFn: ({ signal }) => fetchCurrentWeather(latitude as number, longitude as number, region, signal),
    staleTime: CURRENT_WEATHER_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 1,
    enabled: Number.isFinite(latitude) && Number.isFinite(longitude),
  });
  return {
    ...query,
    data: query.data?.data,
    fetchedAt: query.data?.fetchedAt ?? null,
    responseSource: query.data?.responseSource ?? null,
  };
}
