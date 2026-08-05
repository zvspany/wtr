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
  opacity?: number;
  className?: string;
}

export function WeatherMapCanvas({
  dataset,
  frame,
  center = null,
  interactive = true,
  focusRequest = 0,
  opacity,
  className,
}: WeatherMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const imageOverlayRef = useRef<L.ImageOverlay | null>(null);
  const tileOverlayRef = useRef<L.TileLayer | null>(null);
  const pendingTileOverlayRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [[south, west], [north, east]] = dataset.bounds;
  const centerLatitude = center?.[0] ?? null;
  const centerLongitude = center?.[1] ?? null;
  const layerOpacity = Math.min(1, Math.max(0, opacity ?? (dataset.layer === "radar" ? 0.82 : 1)));
  const opacityRef = useRef(layerOpacity);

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
    const tileOverlayPane = map.createPane("weatherTileOverlay");
    tileOverlayPane.classList.add("weather-tile-overlay-pane");
    tileOverlayPane.style.zIndex = "210";
    tileOverlayPane.style.pointerEvents = "none";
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
      pendingTileOverlayRef.current = null;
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
      pendingTileOverlayRef.current?.remove();
      pendingTileOverlayRef.current = null;
      return;
    }

    if (frame.renderMode === "image-overlay") {
      tileOverlayRef.current?.remove();
      tileOverlayRef.current = null;
      pendingTileOverlayRef.current?.remove();
      pendingTileOverlayRef.current = null;
      if (!imageOverlayRef.current) {
        imageOverlayRef.current = L.imageOverlay(frame.imageUrl, leafletBounds, {
          className: "weather-radar-overlay",
          opacity: opacityRef.current,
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
    if (dataset.renderMode !== "tile") return;
    pendingTileOverlayRef.current?.remove();
    pendingTileOverlayRef.current = null;
    const previousLayer = tileOverlayRef.current;
    const nextLayer = L.tileLayer(frame.tileUrlTemplate, {
      attribution: dataset.source.attribution ?? "",
      bounds: leafletBounds,
      crossOrigin: true,
      maxNativeZoom: dataset.tileOptions.maxNativeZoom,
      maxZoom: dataset.tileOptions.maxZoom,
      minNativeZoom: dataset.tileOptions.minNativeZoom,
      opacity: previousLayer ? 0 : opacityRef.current,
      pane: "weatherTileOverlay",
      subdomains: dataset.tileOptions.subdomains,
    });
    pendingTileOverlayRef.current = nextLayer;
    const promoteLayer = () => {
      nextLayer.off("load", promoteLayer);
      if (pendingTileOverlayRef.current !== nextLayer || !map.hasLayer(nextLayer)) return;
      nextLayer.setOpacity(opacityRef.current);
      if (previousLayer && previousLayer !== nextLayer) previousLayer.remove();
      tileOverlayRef.current = nextLayer;
      pendingTileOverlayRef.current = null;
      markerRef.current?.bringToFront();
    };
    nextLayer.on("load", promoteLayer);
    nextLayer.addTo(map);

    return () => {
      nextLayer.off("load", promoteLayer);
    };
  }, [dataset, east, frame, north, south, west]);

  useEffect(() => {
    opacityRef.current = layerOpacity;
    imageOverlayRef.current?.setOpacity(layerOpacity);
    tileOverlayRef.current?.setOpacity(layerOpacity);
    if (!tileOverlayRef.current) pendingTileOverlayRef.current?.setOpacity(layerOpacity);
  }, [layerOpacity]);

  return <div ref={containerRef} className={cn("weather-map-canvas size-full", className)} />;
}
