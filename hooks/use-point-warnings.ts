"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_GC_TIME, QUERY_STALE_TIME } from "@/lib/constants";
import { fetchPointWarnings } from "@/lib/imgw-api";
import type { WarningMapProductId } from "@/types/weather-map";

export function usePointWarnings(
  kind: WarningMapProductId,
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  enabled = true,
) {
  const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude);
  const query = useQuery({
    queryKey: ["point-warnings", kind, latitude, longitude],
    queryFn: ({ signal }) => fetchPointWarnings(kind, latitude as number, longitude as number, signal),
    staleTime: QUERY_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 2,
    enabled: enabled && hasCoordinates,
  });
  return {
    ...query,
    data: query.data?.data,
    fetchedAt: query.data?.fetchedAt ?? null,
    responseSource: query.data?.responseSource ?? null,
  };
}
