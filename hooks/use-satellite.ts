"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_GC_TIME } from "@/lib/constants";
import { fetchSatelliteDataset } from "@/lib/weather-map-api";
import type { SatelliteProductId } from "@/types/weather-map";

const SATELLITE_STALE_TIME = 60 * 1000;

export function useSatellite(product: SatelliteProductId, enabled = true) {
  const query = useQuery({
    queryKey: ["weather-map", "satellite", product],
    queryFn: ({ signal }) => fetchSatelliteDataset(product, signal),
    staleTime: SATELLITE_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    refetchInterval: enabled ? SATELLITE_STALE_TIME : false,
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
