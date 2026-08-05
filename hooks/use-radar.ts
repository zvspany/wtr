"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_GC_TIME } from "@/lib/constants";
import { fetchRadarDataset } from "@/lib/weather-map-api";
import type { RadarProductId } from "@/types/weather-map";

const RADAR_STALE_TIME = 60 * 1000;

export function useRadar(product: RadarProductId, enabled = true) {
  const query = useQuery({
    queryKey: ["weather-map", "radar", product],
    queryFn: ({ signal }) => fetchRadarDataset(product, signal),
    staleTime: RADAR_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    refetchInterval: enabled ? RADAR_STALE_TIME : false,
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
