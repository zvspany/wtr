"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchCloudObservation } from "@/lib/cloud-observations-api";
import { QUERY_GC_TIME } from "@/lib/constants";

export function useCloudObservation(latitude: number, longitude: number) {
  return useQuery({
    queryKey: ["station-cloud-observation", latitude, longitude],
    queryFn: ({ signal }) => fetchCloudObservation(latitude, longitude, signal),
    enabled: Number.isFinite(latitude) && Number.isFinite(longitude),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    gcTime: QUERY_GC_TIME,
    retry: 1,
  });
}
