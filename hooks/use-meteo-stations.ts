"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchMeteoObservationsResource } from "@/lib/imgw-api";
import { QUERY_GC_TIME, QUERY_STALE_TIME } from "@/lib/constants";

const queryKey = ["meteo-stations"] as const;

export function useMeteoObservations() {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchMeteoObservationsResource(signal),
    select: (snapshot) => snapshot.data,
    staleTime: QUERY_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 2,
  });
}

export function useMeteoStationPositions() {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchMeteoObservationsResource(signal),
    select: (snapshot) => snapshot.data.map(({ name, latitude, longitude }) => ({ name, latitude, longitude })),
    staleTime: QUERY_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 2,
  });
}

export function useMeteoObservation(id: string) {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchMeteoObservationsResource(signal),
    select: (snapshot) => ({
      ...snapshot,
      data: snapshot.data.find((observation) => observation.id === id) ?? null,
    }),
    staleTime: QUERY_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    retry: 2,
  });
}
