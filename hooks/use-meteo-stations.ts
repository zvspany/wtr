"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchMeteoObservations } from "@/lib/imgw-api";
import { QUERY_GC_TIME, QUERY_STALE_TIME } from "@/lib/constants";

const queryKey = ["meteo-stations"] as const;

export function useMeteoObservations() {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchMeteoObservations(signal),
    staleTime: QUERY_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 2,
  });
}

export function useMeteoStationPositions() {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchMeteoObservations(signal),
    select: (observations) => observations.map(({ name, latitude, longitude }) => ({ name, latitude, longitude })),
    staleTime: QUERY_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 2,
  });
}
