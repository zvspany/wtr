"use client";

import dynamic from "next/dynamic";

export const LazyRadarMapCanvas = dynamic(
  () => import("@/components/map/radar-map-canvas").then((module) => module.RadarMapCanvas),
  {
    ssr: false,
    loading: () => <div className="size-full animate-pulse bg-surface-muted" aria-hidden="true" />,
  },
);
