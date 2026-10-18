"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchMoonDetails } from "@/lib/moon-api";
import { QUERY_GC_TIME } from "@/lib/constants";

export function useMoon(date: string, timeZone: string) {
  return useQuery({
    queryKey: ["moon", date, timeZone],
    queryFn: ({ signal }) => fetchMoonDetails(date, timeZone, signal),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    gcTime: QUERY_GC_TIME,
    retry: 1,
  });
}
