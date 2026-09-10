"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRadar } from "@/hooks/use-radar";
import { fetchSriImagePixels } from "@/lib/radar-image";
import {
  analyzeNearbyPrecipitation,
  isRadarFrameFresh,
  normalizeRadarNearbyRadius,
  RADAR_NEARBY_MAX_AGE_MS,
  type NearbyPrecipitation,
} from "@/lib/radar-nearby";
import { useWeatherStore } from "@/lib/store";
import { getWeatherCapabilities, type WeatherRegion } from "@/types/weather-region";

export function useNearbyPrecipitation(
  latitude: number | undefined,
  longitude: number | undefined,
  region: WeatherRegion,
) {
  const radiusKm = normalizeRadarNearbyRadius(useWeatherStore((state) => state.radarNearbyRadiusKm));
  const enabled =
    getWeatherCapabilities(region).nearbyPrecipitation && Number.isFinite(latitude) && Number.isFinite(longitude);
  const radar = useRadar("sri", enabled);
  const frame = radar.data?.frames.at(-1);
  const timestamp = frame?.timestamp;
  const [now, setNow] = useState(() => Date.now());
  const fresh = !!frame && isRadarFrameFresh(frame.timestamp, Math.max(now, radar.dataUpdatedAt));
  const lat = latitude === undefined ? undefined : Number(latitude.toFixed(4));
  const lon = longitude === undefined ? undefined : Number(longitude.toFixed(4));

  useEffect(() => {
    if (!enabled) return;
    const update = () => setNow(Date.now());
    const interval = window.setInterval(update, 15_000);
    const expiresAt = timestamp ? Date.parse(timestamp) + RADAR_NEARBY_MAX_AGE_MS : NaN;
    const timeout = Number.isFinite(expiresAt)
      ? window.setTimeout(update, Math.max(0, expiresAt - Date.now()))
      : undefined;
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", update);
    };
  }, [enabled, timestamp]);

  const pixels = useQuery({
    queryKey: ["radar-nearby-image", frame?.imageUrl],
    queryFn: ({ signal }) => fetchSriImagePixels(frame!.imageUrl, signal),
    enabled: enabled && fresh,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: 1,
  });
  const analysis = useQuery({
    queryKey: ["radar-nearby", frame?.imageUrl, frame?.timestamp, radar.data?.bounds, lat, lon, radiusKm],
    queryFn: () => analyzeNearbyPrecipitation(pixels.data!, radar.data!.bounds, lat!, lon!, radiusKm),
    enabled: enabled && fresh && !!pixels.data,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });

  let result: NearbyPrecipitation | { status: "disabled" | "loading" | "stale" };
  if (!enabled) result = { status: "disabled" };
  else if (frame && !fresh) result = { status: "stale" };
  else if (radar.isError || pixels.isError || analysis.isError) result = { status: "unavailable" };
  else result = analysis.data ?? { status: "loading" };

  const retry = async () => {
    await radar.refetch();
    if (fresh && pixels.isError) await pixels.refetch();
    if (fresh && analysis.isError) await analysis.refetch();
  };

  return {
    result,
    timestamp: frame?.timestamp,
    retry,
    isFetching: radar.isFetching || pixels.isFetching || analysis.isFetching,
  };
}
