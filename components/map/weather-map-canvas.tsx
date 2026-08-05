"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { cn } from "@/lib/utils";
import type { WeatherMapDataset, WeatherMapFrame } from "@/types/weather-map";

interface WeatherMapCanvasProps {
  dataset: WeatherMapDataset;
  frame?: WeatherMapFrame | null;
  center?: [number, number] | null;
  interactive?: boolean;
  focusRequest?: number;
  className?: string;
}

export function WeatherMapCanvas({
  dataset,
  frame,
  center = null,
  interactive = true,
  focusRequest = 0,
  className,
}: WeatherMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const imageOverlayRef = useRef<L.ImageOverlay | null>(null);
  const tileOverlayRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [[south, west], [north, east]] = dataset.bounds;
  const centerLatitude = center?.[0] ?? null;
  const centerLongitude = center?.[1] ?? null;

  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current, {
      attributionControl: interactive,
      boxZoom: interactive,
      doubleClickZoom: interactive,
      dragging: interactive,
      keyboard: interactive,
      scrollWheelZoom: interactive,
      touchZoom: interactive,
      zoomControl: interactive,
    });
    const baseMapPane = map.createPane("weatherBaseMap");
    baseMapPane.classList.add("weather-base-map-pane");
    baseMapPane.style.zIndex = "200";
    const satellitePane = map.createPane("weatherSatellite");
    satellitePane.classList.add("weather-satellite-pane");
    satellitePane.style.zIndex = "210";
    satellitePane.style.pointerEvents = "none";
    map.fitBounds(
      [
        [south, west],
        [north, east],
      ],
      { animate: false, padding: [12, 12] },
    );

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      pane: "weatherBaseMap",
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    const resizeObserver = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resizeObserver.observe(containerRef.current);
    mapRef.current = map;

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      imageOverlayRef.current = null;
      tileOverlayRef.current = null;
      markerRef.current = null;
    };
  }, [dataset.layer, dataset.renderMode, east, interactive, north, south, west]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const leafletBounds = L.latLngBounds([south, west], [north, east]);

    if (centerLatitude !== null && centerLongitude !== null) {
      const location: L.LatLngExpression = [centerLatitude, centerLongitude];
      map.setView(location, dataset.layer === "satellite" ? 6 : interactive ? 7 : 6, { animate: false });
      if (!markerRef.current) {
        markerRef.current = L.circleMarker(location, {
          radius: interactive ? 7 : 5,
          weight: 3,
          color: "hsl(var(--surface-raised))",
          fillColor: "hsl(var(--accent))",
          fillOpacity: 1,
        }).addTo(map);
      } else {
        markerRef.current.setLatLng(location);
      }
    } else {
      map.fitBounds(leafletBounds, { animate: false, padding: [12, 12] });
      markerRef.current?.remove();
      markerRef.current = null;
    }
  }, [centerLatitude, centerLongitude, dataset.layer, east, focusRequest, interactive, north, south, west]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const leafletBounds = L.latLngBounds([south, west], [north, east]);

    if (!frame) {
      imageOverlayRef.current?.remove();
      imageOverlayRef.current = null;
      tileOverlayRef.current?.remove();
      tileOverlayRef.current = null;
      return;
    }

    if (frame.renderMode === "image-overlay") {
      tileOverlayRef.current?.remove();
      tileOverlayRef.current = null;
      if (!imageOverlayRef.current) {
        imageOverlayRef.current = L.imageOverlay(frame.imageUrl, leafletBounds, {
          className: "weather-radar-overlay",
          opacity: 0.82,
        }).addTo(map);
      } else {
        imageOverlayRef.current.setBounds(leafletBounds);
        imageOverlayRef.current.setUrl(frame.imageUrl);
      }
      imageOverlayRef.current.bringToFront();
      markerRef.current?.bringToFront();
      return;
    }

    imageOverlayRef.current?.remove();
    imageOverlayRef.current = null;
    const previousLayer = tileOverlayRef.current;
    const nextLayer = L.tileLayer(frame.tileUrlTemplate, {
      attribution: dataset.source.attribution ?? "",
      bounds: leafletBounds,
      crossOrigin: true,
      maxNativeZoom: 6,
      maxZoom: 16,
      minNativeZoom: 4,
      opacity: previousLayer ? 0 : 1,
      pane: "weatherSatellite",
      subdomains: "abcd",
    });
    tileOverlayRef.current = nextLayer;
    nextLayer.on("load", () => {
      if (tileOverlayRef.current !== nextLayer) {
        nextLayer.remove();
        return;
      }
      nextLayer.setOpacity(1);
      if (previousLayer && previousLayer !== nextLayer) previousLayer.remove();
      markerRef.current?.bringToFront();
    });
    nextLayer.addTo(map);

    return () => {
      nextLayer.off("load");
    };
  }, [dataset.source.attribution, east, frame, north, south, west]);

  return <div ref={containerRef} className={cn("weather-map-canvas size-full", className)} />;
}
