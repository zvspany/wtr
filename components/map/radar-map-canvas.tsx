"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { cn } from "@/lib/utils";
import type { WeatherMapBounds, WeatherMapFrame } from "@/types/weather-map";

interface RadarMapCanvasProps {
  frame?: WeatherMapFrame | null;
  bounds: WeatherMapBounds;
  center?: [number, number] | null;
  interactive?: boolean;
  focusRequest?: number;
  className?: string;
}

export function RadarMapCanvas({
  frame,
  bounds,
  center = null,
  interactive = true,
  focusRequest = 0,
  className,
}: RadarMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [[south, west], [north, east]] = bounds;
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
    map.fitBounds(
      [
        [south, west],
        [north, east],
      ],
      { animate: false, padding: [12, 12] },
    );

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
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
      overlayRef.current = null;
      markerRef.current = null;
    };
  }, [east, interactive, north, south, west]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const leafletBounds = L.latLngBounds([south, west], [north, east]);

    if (centerLatitude !== null && centerLongitude !== null) {
      const location: L.LatLngExpression = [centerLatitude, centerLongitude];
      map.setView(location, interactive ? 7 : 6, { animate: false });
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
  }, [centerLatitude, centerLongitude, east, focusRequest, interactive, north, south, west]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const leafletBounds = L.latLngBounds([south, west], [north, east]);

    if (!frame) {
      overlayRef.current?.remove();
      overlayRef.current = null;
      return;
    }

    if (!overlayRef.current) {
      overlayRef.current = L.imageOverlay(frame.imageUrl, leafletBounds, {
        className: "weather-radar-overlay",
        opacity: 0.82,
      }).addTo(map);
    } else {
      overlayRef.current.setBounds(leafletBounds);
      overlayRef.current.setUrl(frame.imageUrl);
    }
    overlayRef.current.bringToFront();
    markerRef.current?.bringToFront();
  }, [east, frame, north, south, west]);

  return <div ref={containerRef} className={cn("weather-map-canvas size-full", className)} />;
}
