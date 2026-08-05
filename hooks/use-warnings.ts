"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchWarnings } from "@/lib/imgw-api";
import { QUERY_GC_TIME, QUERY_STALE_TIME } from "@/lib/constants";

export function useWarnings(enabled = true) {
  const query = useQuery({
    queryKey: ["warnings"],
    queryFn: ({ signal }) => fetchWarnings(signal),
    staleTime: QUERY_STALE_TIME,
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
