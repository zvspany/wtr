"use client";

import dynamic from "next/dynamic";

export const LazyWeatherMapCanvas = dynamic(
  () => import("@/components/map/weather-map-canvas").then((module) => module.WeatherMapCanvas),
  {
    ssr: false,
    loading: () => <div className="size-full animate-pulse bg-surface-muted" aria-hidden="true" />,
  },
);
