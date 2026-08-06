"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { QUERY_GC_TIME } from "@/lib/constants";
import { fetchWindDataset, fetchWindField } from "@/lib/weather-map-api";
import {
  getWindFieldRequests,
  mergeWindFields,
  normalizeWindRequestBounds,
  resolveWindViewportModel,
} from "@/lib/weather-map-wind";
import type { ResolvedWindModelId, WeatherMapBounds, WeatherMapWindFrame, WindModelId } from "@/types/weather-map";

const WIND_CATALOG_STALE_TIME = 5 * 60 * 1000;
const WIND_FIELD_STALE_TIME = 30 * 60 * 1000;

export function useWindMap(
  model: WindModelId,
  coordinates: [number, number] | null,
  viewportBounds: WeatherMapBounds | null,
  enabled = true,
) {
  const requestModel = resolveWindViewportModel(model, viewportBounds);
  const query = useQuery({
    queryKey: ["weather-map", "wind", "catalog", requestModel, coordinates?.[0] ?? null, coordinates?.[1] ?? null],
    queryFn: ({ signal }) => fetchWindDataset(requestModel, coordinates, signal),
    staleTime: WIND_CATALOG_STALE_TIME,
    gcTime: QUERY_GC_TIME,
    refetchInterval: enabled ? WIND_CATALOG_STALE_TIME : false,
    refetchIntervalInBackground: false,
    retry: 2,
    enabled,
    placeholderData: (previousData) => previousData,
  });

  return {
    ...query,
    data: query.data?.data,
    fetchedAt: query.data?.fetchedAt ?? null,
    responseSource: query.data?.responseSource ?? null,
    requestModel,
  };
}

export function useWindField(
  model: ResolvedWindModelId | null,
  frame: WeatherMapWindFrame | null,
  viewportBounds: WeatherMapBounds | null,
  enabled = true,
  frames: WeatherMapWindFrame[] = [],
) {
  const queryClient = useQueryClient();
  const bounds = useMemo(() => (viewportBounds ? normalizeWindRequestBounds(viewportBounds) : null), [viewportBounds]);
  const requests = useMemo(() => (model && bounds ? getWindFieldRequests(model, bounds) : []), [bounds, model]);
  const canLoad = enabled && Boolean(model && frame && requests.length);
  const makeQueryOptions = useCallback(
    (request: (typeof requests)[number], selectedFrame: WeatherMapWindFrame) => ({
      queryKey: [
        "weather-map",
        "wind",
        "field",
        model,
        selectedFrame.runTimestamp,
        selectedFrame.timestamp,
        request.id,
      ] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        if (!model) throw new Error("Wind field request is incomplete.");
        return fetchWindField(
          model,
          selectedFrame.runTimestamp,
          selectedFrame.timestamp,
          request.bounds,
          request.stride,
          signal,
        );
      },
      staleTime: WIND_FIELD_STALE_TIME,
      gcTime: QUERY_GC_TIME,
      retry: 1,
    }),
    [model],
  );
  const query = useQueries({
    queries: frame
      ? requests.map((request) => ({
          ...makeQueryOptions(request, frame),
          enabled: canLoad,
        }))
      : [],
    combine: (results) => {
      const snapshots = results.flatMap((result) => (result.data ? [result.data] : []));
      const fields = snapshots.map((snapshot) => snapshot.data);
      return {
        data: mergeWindFields(fields),
        fetchedAt:
          snapshots
            .map((snapshot) => snapshot.fetchedAt)
            .filter(Boolean)
            .sort()
            .at(-1) ?? null,
        responseSource: snapshots.some((snapshot) => snapshot.responseSource === "network")
          ? ("network" as const)
          : snapshots.length
            ? ("cache" as const)
            : null,
        isPending: results.length > 0 && results.every((result) => result.isPending && !result.data),
        isFetching: results.some((result) => result.isFetching),
        isError: results.some((result) => result.isError),
        refetch: () => Promise.all(results.map((result) => result.refetch())),
      };
    },
  });

  useEffect(() => {
    if (!canLoad || !frame || query.isFetching || !query.data || frames.length < 2) return;
    const frameIndex = frames.findIndex((candidate) => candidate.timestamp === frame.timestamp);
    if (frameIndex < 0) return;
    const adjacentFrames = [frames[frameIndex - 1], frames[frameIndex + 1]].filter(
      (candidate): candidate is WeatherMapWindFrame => Boolean(candidate),
    );
    const timer = window.setTimeout(() => {
      for (const adjacentFrame of adjacentFrames) {
        for (const request of requests) {
          void queryClient.prefetchQuery(makeQueryOptions(request, adjacentFrame));
        }
      }
    }, 1_500);
    return () => window.clearTimeout(timer);
  }, [canLoad, frame, frames, makeQueryOptions, query.data, query.isFetching, queryClient, requests]);

  return {
    ...query,
    requestBounds: bounds,
  };
}
