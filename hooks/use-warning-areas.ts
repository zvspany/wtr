"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_GC_TIME } from "@/lib/constants";
import { fetchWarningAreaGeometry } from "@/lib/weather-map-api";
import type { WarningMapProductId } from "@/types/weather-map";

const WARNING_AREAS_STALE_TIME = 24 * 60 * 60 * 1000;

export function useWarningAreas(kind: WarningMapProductId, enabled = true) {
  const query = useQuery({
    queryKey: ["weather-map", "warning-areas", kind],
    queryFn: ({ signal }) => fetchWarningAreaGeometry(kind, signal),
    staleTime: WARNING_AREAS_STALE_TIME,
    gcTime: QUERY_GC_TIME,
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
