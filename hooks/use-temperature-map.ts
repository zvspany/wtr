"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_GC_TIME } from "@/lib/constants";
import { fetchTemperatureDataset } from "@/lib/weather-map-api";
import type { TemperatureModelId } from "@/types/weather-map";

const TEMPERATURE_STALE_TIME = 5 * 60 * 1000;

export function useTemperatureMap(model: TemperatureModelId, coordinates: [number, number] | null, enabled = true) {
  const query = useQuery({
    queryKey: ["weather-map", "temperature", model, coordinates?.[0] ?? null, coordinates?.[1] ?? null],
    queryFn: ({ signal }) => fetchTemperatureDataset(model, coordinates, signal),
    staleTime: TEMPERATURE_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    refetchInterval: enabled ? TEMPERATURE_STALE_TIME : false,
    refetchIntervalInBackground: false,
    retry: 2,
    enabled,
  });

  return {
    ...query,
    data: query.data?.data,
    fetchedAt: query.data?.fetchedAt ?? null,
    responseSource: query.data?.responseSource ?? null,
  };
}
