"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_GC_TIME } from "@/lib/constants";
import { fetchLightningDataset } from "@/lib/weather-map-api";

const LIGHTNING_STALE_TIME = 60 * 1000;

export function useLightning(enabled = true) {
  const query = useQuery({
    queryKey: ["weather-map", "lightning", "perun"],
    queryFn: ({ signal }) => fetchLightningDataset(signal),
    staleTime: LIGHTNING_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    refetchInterval: enabled ? LIGHTNING_STALE_TIME : false,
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
