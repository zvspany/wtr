"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Field, WindLayer } from "leaflet-wind";
import { AdministrativeBoundaryLayer } from "@/components/map/administrative-boundary-layer";
import { WindSpeedCanvasLayer } from "@/components/map/wind-speed-canvas-layer";
import { needsAdministrativeBoundaryOverlay } from "@/lib/weather-map-boundaries";
import { getTemperatureExtremeIds, selectCurrentObservationPoints } from "@/lib/weather-map-observations";
import { fetchTemperaturePoint } from "@/lib/weather-map-api";
import { decodeRadarPixel, formatRadarReading } from "@/lib/weather-map-radar";
import {
  getMeteorologicalWindDirection,
  getWindLatitudeCorrection,
  getWindParticleVelocityScale,
  interpolateWindVector,
} from "@/lib/weather-map-wind";
import { cn } from "@/lib/utils";
import { formatTemperature, formatWindSpeed, getWindDirection } from "@/lib/weather-utils";
import type { Language } from "@/lib/i18n";
import type { MeteoObservation } from "@/types/imgw";
import type { PrecipitationUnit, TemperatureUnit, WindSpeedUnit } from "@/types/units";
import type {
  WarningMapFeatureProperties,
  WeatherMapBounds,
  WeatherMapDataset,
  WeatherMapFrame,
  WindField,
} from "@/types/weather-map";

interface WeatherMapCanvasProps {
  dataset: WeatherMapDataset;
  frame?: WeatherMapFrame | null;
  center?: [number, number] | null;
  interactive?: boolean;
  focusRequest?: number;
  opacity?: number;
  language?: Language;
  temperatureUnit?: TemperatureUnit;
  windSpeedUnit?: WindSpeedUnit;
  precipitationUnit?: PrecipitationUnit;
  onObservationSelect?: (observationId: string) => void;
  getObservationDetailsLabel?: (stationName: string) => string;
  selectedWarningAreaId?: string | null;
  onWarningAreaSelect?: (areaId: string) => void;
  getWarningAreaDetailsLabel?: (areaName: string, warningCount: number) => string;
  temperaturePointLabels?: {
    loading: string;
    error: string;
  };
  radarPointLabels?: {
    loading: string;
    unavailable: string;
    product: string;
  };
  windField?: WindField | null;
  windAnimationEnabled?: boolean;
  windPointLabels?: {
    unavailable: string;
  };
  onViewportChange?: (bounds: WeatherMapBounds) => void;
  className?: string;
}

class DevicePixelRatioWindLayer extends WindLayer {
  override _createCanvas(id: string | number, zIndex: number) {
    const canvas = super._createCanvas(id, zIndex);
    canvas.style.width = `${this._width}px`;
    canvas.style.height = `${this._height}px`;
    return canvas;
  }

  override unproject(pixel: [number, number]) {
    const ratio = this.devicePixelRatio || 1;
    return super.unproject([pixel[0] / ratio, pixel[1] / ratio]);
  }
}

function createPointPopupContent(primary: string, secondary?: string) {
  const root = document.createElement("div");
  root.className = "weather-temperature-popup";
  const value = document.createElement("strong");
  value.className = "weather-temperature-popup__value";
  value.textContent = primary;
  root.append(value);
  if (secondary) {
    const details = document.createElement("span");
    details.className = "weather-temperature-popup__details";
    details.textContent = secondary;
    root.append(details);
  }
  return root;
}

function createWindParticleField(field: WindField) {
  const fieldWest = field.bounds[0][1];
  const fieldNorth = field.bounds[1][0];
  const originalWarn = globalThis.console.warn;
  globalThis.console.warn = (...arguments_: unknown[]) => {
    if (arguments_[0] !== "[wind-core]: The data is flipY") originalWarn(...arguments_);
  };
  try {
    const deltaY = Math.abs(field.deltaY);
    const projectedV = field.v.map((value, index) => {
      const row = Math.floor(index / field.cols);
      const latitude = fieldNorth - row * deltaY;
      return value * getWindLatitudeCorrection(latitude);
    });
    return new Field({
      xmin: fieldWest,
      ymin: fieldNorth - (field.rows - 0.000001) * deltaY,
      xmax: fieldWest + (field.cols - 0.000001) * field.deltaX,
      ymax: fieldNorth,
      deltaX: field.deltaX,
      deltaY,
      cols: field.cols,
      rows: field.rows,
      us: field.u,
      vs: projectedV,
      flipY: true,
      wrapX: false,
    });
  } finally {
    globalThis.console.warn = originalWarn;
  }
}

function waitForImage(image: HTMLImageElement) {
  if (image.complete && image.naturalWidth > 0) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      image.removeEventListener("load", handleLoad);
      image.removeEventListener("error", handleError);
    };
    const handleLoad = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      reject(new Error("Unable to load the radar image."));
    };
    image.addEventListener("load", handleLoad);
    image.addEventListener("error", handleError);
    if (image.complete && image.naturalWidth > 0) handleLoad();
  });
}

function readRadarPixel(
  image: HTMLImageElement,
  map: L.Map,
  location: L.LatLng,
  bounds: [[number, number], [number, number]],
) {
  const [[south, west], [north, east]] = bounds;
  const northWest = map.latLngToLayerPoint([north, west]);
  const southEast = map.latLngToLayerPoint([south, east]);
  const point = map.latLngToLayerPoint(location);
  const width = southEast.x - northWest.x;
  const height = southEast.y - northWest.y;
  if (width <= 0 || height <= 0 || image.naturalWidth <= 0 || image.naturalHeight <= 0) return null;

  const xRatio = (point.x - northWest.x) / width;
  const yRatio = (point.y - northWest.y) / height;
  if (xRatio < 0 || xRatio > 1 || yRatio < 0 || yRatio > 1) return null;

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0);
  const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(xRatio * canvas.width)));
  const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(yRatio * canvas.height)));
  const pixel = context.getImageData(x, y, 1, 1).data;
  return [pixel[0], pixel[1], pixel[2], pixel[3]] as const;
}

function warningColor(level: number | null) {
  if (level === 3) return "hsl(var(--warning-level-3))";
  if (level === 2) return "hsl(var(--warning-level-2))";
  if (level === 1) return "hsl(var(--warning-level-1))";
  if (level === -1) return "hsl(var(--warning-drought))";
  return "hsl(var(--muted))";
}

function warningFeatureStyle(
  properties: WarningMapFeatureProperties,
  opacity: number,
  selectedWarningAreaId: string | null,
): L.PathOptions {
  const hasWarnings = properties.warningIds.length > 0;
  const active = properties.status === "active";
  const selected = properties.id === selectedWarningAreaId;
  const color = hasWarnings ? warningColor(properties.level) : "hsl(var(--border))";
  return {
    color,
    dashArray: properties.status === "upcoming" ? "6 5" : undefined,
    fillColor: color,
    fillOpacity: hasWarnings ? (active ? 0.52 : 0.3) * opacity : 0.025 * opacity,
    opacity: hasWarnings ? (active ? 0.95 : 0.72) * opacity : 0.42 * opacity,
    weight: selected ? 3 : hasWarnings ? 1.5 : 0.7,
  };
}

function observationMeasuredAt(observation: MeteoObservation, product: "temperature" | "wind") {
  return product === "temperature" ? observation.temperatureMeasuredAt : observation.windMeasuredAt;
}

function createObservationIcon(
  observation: MeteoObservation,
  product: "temperature" | "wind",
  language: Language,
  temperatureUnit: TemperatureUnit,
  windSpeedUnit: WindSpeedUnit,
  isPrimary: boolean,
  temperatureExtreme: "coldest" | "hottest" | null,
  interactive: boolean,
) {
  const root = document.createElement("div");
  const value =
    product === "temperature"
      ? formatTemperature(observation.temperature, language, temperatureUnit)
      : formatWindSpeed(observation.windSpeed, language, windSpeedUnit);
  const emphasized = product === "wind" && (observation.windSpeed ?? 0) >= 10;
  root.className = cn(
    "weather-observation-marker",
    product === "temperature" ? "weather-observation-marker--temperature" : "weather-observation-marker--wind",
    emphasized && "weather-observation-marker--emphasized",
    isPrimary && "weather-observation-marker--primary",
    temperatureExtreme === "coldest" && "weather-observation-marker--coldest",
    temperatureExtreme === "hottest" && "weather-observation-marker--hottest",
    interactive && "weather-observation-marker--interactive",
  );
  root.title = `${observation.name}: ${value}`;

  const indicator = document.createElement("span");
  indicator.className = "weather-observation-marker__indicator";
  indicator.setAttribute("aria-hidden", "true");
  if (product === "wind" && observation.windDirection !== null) {
    indicator.textContent = "↑";
    indicator.style.transform = `rotate(${Math.round(observation.windDirection)}deg)`;
  }

  const label = document.createElement("span");
  label.className = "weather-observation-marker__value";
  label.textContent = value;
  root.append(indicator, label);

  return L.divIcon({
    className: "weather-observation-icon",
    html: root,
    iconAnchor: [0, 0],
    iconSize: [1, 1],
  });
}

export function WeatherMapCanvas({
  dataset,
  frame,
  center = null,
  interactive = true,
  focusRequest = 0,
  opacity,
  language = "pl",
  temperatureUnit = "c",
  windSpeedUnit = "kmh",
  precipitationUnit = "mm",
  onObservationSelect,
  getObservationDetailsLabel,
  selectedWarningAreaId = null,
  onWarningAreaSelect,
  getWarningAreaDetailsLabel,
  temperaturePointLabels,
  radarPointLabels,
  windField = null,
  windAnimationEnabled = true,
  windPointLabels,
  onViewportChange,
  className,
}: WeatherMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const imageOverlayRef = useRef<L.ImageOverlay | null>(null);
  const tileOverlayRef = useRef<L.TileLayer | null>(null);
  const pendingTileOverlayRef = useRef<L.TileLayer | null>(null);
  const observationLayerRef = useRef<L.LayerGroup | null>(null);
  const warningLayerRef = useRef<L.GeoJSON | null>(null);
  const administrativeBoundaryLayerRef = useRef<AdministrativeBoundaryLayer | null>(null);
  const windSpeedLayerRef = useRef<WindSpeedCanvasLayer | null>(null);
  const windParticleLayerRef = useRef<WindLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const temperaturePointMarkerRef = useRef<L.CircleMarker | null>(null);
  const temperaturePopupRef = useRef<L.Popup | null>(null);
  const temperatureRequestRef = useRef<AbortController | null>(null);
  const radarPointMarkerRef = useRef<L.CircleMarker | null>(null);
  const radarPopupRef = useRef<L.Popup | null>(null);
  const radarRequestRef = useRef(0);
  const windPointMarkerRef = useRef<L.CircleMarker | null>(null);
  const windPopupRef = useRef<L.Popup | null>(null);
  const viewportChangeRef = useRef(onViewportChange);
  const datasetBoundsRef = useRef(dataset.bounds);
  const [[south, west], [north, east]] = dataset.bounds;
  const centerLatitude = center?.[0] ?? null;
  const centerLongitude = center?.[1] ?? null;
  const layerOpacity = Math.min(1, Math.max(0, opacity ?? (dataset.layer === "radar" ? 0.82 : 1)));
  const opacityRef = useRef(layerOpacity);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    viewportChangeRef.current = onViewportChange;
  }, [onViewportChange]);

  useEffect(() => {
    datasetBoundsRef.current = dataset.bounds;
  }, [dataset.bounds]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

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
    const windFieldPane = map.createPane("weatherWindField");
    windFieldPane.classList.add("weather-wind-field-pane");
    windFieldPane.style.zIndex = "205";
    windFieldPane.style.pointerEvents = "none";
    const observationPane = map.createPane("weatherObservations");
    observationPane.classList.add("weather-observation-pane");
    observationPane.style.zIndex = "450";
    const warningPane = map.createPane("weatherWarnings");
    warningPane.classList.add("weather-warning-pane");
    warningPane.style.zIndex = "400";
    const administrativeBoundaryPane = map.createPane("weatherAdministrativeBoundaries");
    administrativeBoundaryPane.classList.add("weather-administrative-boundary-pane");
    administrativeBoundaryPane.style.zIndex = "430";
    administrativeBoundaryPane.style.pointerEvents = "none";
    map.fitBounds(datasetBoundsRef.current, { animate: false, padding: [12, 12] });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      pane: "weatherBaseMap",
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    const resizeObserver = new ResizeObserver(() => {
      if (mapRef.current === map) map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(containerRef.current);
    mapRef.current = map;
    const reportViewport = () => {
      if (mapRef.current !== map) return;
      const bounds = map.getBounds();
      viewportChangeRef.current?.([
        [Math.max(-85, bounds.getSouth()), bounds.getWest()],
        [Math.min(85, bounds.getNorth()), bounds.getEast()],
      ]);
    };
    map.on("moveend", reportViewport);
    const initialViewportTimer = window.setTimeout(reportViewport, 0);

    return () => {
      window.clearTimeout(initialViewportTimer);
      map.off("moveend", reportViewport);
      resizeObserver.disconnect();
      if (mapRef.current === map) mapRef.current = null;
      map.remove();
      imageOverlayRef.current = null;
      tileOverlayRef.current = null;
      pendingTileOverlayRef.current = null;
      observationLayerRef.current = null;
      warningLayerRef.current = null;
      administrativeBoundaryLayerRef.current = null;
      windSpeedLayerRef.current = null;
      windParticleLayerRef.current = null;
      markerRef.current = null;
      temperaturePointMarkerRef.current = null;
      temperaturePopupRef.current = null;
      temperatureRequestRef.current?.abort();
      temperatureRequestRef.current = null;
      radarPointMarkerRef.current = null;
      radarPopupRef.current = null;
      radarRequestRef.current += 1;
      windPointMarkerRef.current = null;
      windPopupRef.current = null;
    };
  }, [dataset.layer, dataset.renderMode, interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const leafletBounds = L.latLngBounds(datasetBoundsRef.current);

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
          pane: "weatherObservations",
        }).addTo(map);
      } else {
        markerRef.current.setLatLng(location);
      }
    } else {
      map.fitBounds(leafletBounds, { animate: false, padding: [12, 12] });
      markerRef.current?.remove();
      markerRef.current = null;
    }
  }, [centerLatitude, centerLongitude, dataset.layer, focusRequest, interactive]);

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
          crossOrigin: true,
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
    if (dataset.renderMode !== "tile" || frame.renderMode !== "tile") return;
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
    const map = mapRef.current;
    if (!map || dataset.layer !== "wind" || !windField) return;
    const speedLayer = new WindSpeedCanvasLayer(windField, opacityRef.current).addTo(map);
    windSpeedLayerRef.current = speedLayer;
    const attribution = dataset.source.attribution;
    if (attribution) map.attributionControl?.addAttribution(attribution);

    let particleLayer: WindLayer | null = null;
    if (windAnimationEnabled && !prefersReducedMotion) {
      const field = createWindParticleField(windField);
      const mobile = map.getSize().x < 700;
      particleLayer = new DevicePixelRatioWindLayer(`weather-wind-${windField.timestamp}`, field, {
        devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
        zIndex: 220,
        windOptions: {
          colorScale: "rgba(248, 250, 252, 0.78)",
          frameRate: mobile ? 34 : 28,
          globalAlpha: 0.86,
          lineWidth: mobile ? 0.75 : 0.9,
          maxAge: mobile ? 18 : 22,
          paths: mobile ? 320 : Math.min(1_200, Math.round((map.getSize().x * map.getSize().y) / 900)),
          velocityScale: () => getWindParticleVelocityScale(map.getZoom()),
        },
      }).addTo(map);
      if (particleLayer.canvas) {
        const mapSize = map.getSize();
        particleLayer.canvas.classList.add("weather-wind-particles");
        particleLayer.canvas.style.pointerEvents = "none";
        particleLayer.canvas.style.zIndex = "220";
        particleLayer.canvas.style.width = `${mapSize.x}px`;
        particleLayer.canvas.style.height = `${mapSize.y}px`;
      }
      windParticleLayerRef.current = particleLayer;
      administrativeBoundaryLayerRef.current?.bringToFront();
    }

    const clearParticles = () => particleLayer?.wind?.clearCanvas();
    const resumeParticles = () => {
      if (document.visibilityState !== "visible" || !particleLayer?.wind) return;
      particleLayer.wind.clearCanvas();
      particleLayer.wind.prerender();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") resumeParticles();
      else clearParticles();
    };
    map.on("movestart zoomstart", clearParticles);
    map.on("moveend zoomend", resumeParticles);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    markerRef.current?.bringToFront();

    return () => {
      map.off("movestart zoomstart", clearParticles);
      map.off("moveend zoomend", resumeParticles);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (attribution) map.attributionControl?.removeAttribution(attribution);
      speedLayer.remove();
      particleLayer?.remove();
      if (windSpeedLayerRef.current === speedLayer) windSpeedLayerRef.current = null;
      if (windParticleLayerRef.current === particleLayer) windParticleLayerRef.current = null;
    };
  }, [dataset, prefersReducedMotion, windAnimationEnabled, windField]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || dataset.layer !== "temperature" || !frame || !temperaturePointLabels) return;

    const handleMapClick = async (event: L.LeafletMouseEvent) => {
      const { lat, lng } = event.latlng;
      const withinBounds = lat >= south && lat <= north && lng >= west && lng <= east;
      temperatureRequestRef.current?.abort();
      if (temperaturePopupRef.current) map.closePopup(temperaturePopupRef.current);
      temperaturePointMarkerRef.current?.remove();

      const controller = new AbortController();
      temperatureRequestRef.current = controller;
      temperaturePointMarkerRef.current = L.circleMarker(event.latlng, {
        radius: 5,
        weight: 2,
        color: "hsl(var(--surface-raised))",
        fillColor: "hsl(var(--accent))",
        fillOpacity: 1,
        pane: "weatherObservations",
      }).addTo(map);

      const popup = L.popup({
        className: "weather-temperature-leaflet-popup",
        closeButton: true,
        maxWidth: 220,
        offset: [0, -7],
      })
        .setLatLng(event.latlng)
        .setContent(createPointPopupContent(temperaturePointLabels.loading))
        .openOn(map);
      temperaturePopupRef.current = popup;

      if (!withinBounds) {
        popup.setContent(createPointPopupContent(temperaturePointLabels.error));
        return;
      }

      try {
        const result = await fetchTemperaturePoint(dataset.model, lat, lng, frame.timestamp, controller.signal);
        if (controller.signal.aborted || temperaturePopupRef.current !== popup) return;
        const formattedTime = new Intl.DateTimeFormat(language === "pl" ? "pl-PL" : "en-GB", {
          weekday: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Warsaw",
        }).format(new Date(result.timestamp));
        popup.setContent(
          createPointPopupContent(
            formatTemperature(result.temperatureC, language, temperatureUnit),
            `${result.modelName} · ${formattedTime}`,
          ),
        );
      } catch {
        if (controller.signal.aborted || temperaturePopupRef.current !== popup) return;
        popup.setContent(createPointPopupContent(temperaturePointLabels.error));
      }
    };

    const clearPopupReference = (event: L.PopupEvent) => {
      if (temperaturePopupRef.current && event.popup !== temperaturePopupRef.current) return;
      temperaturePopupRef.current = null;
      temperatureRequestRef.current?.abort();
      temperatureRequestRef.current = null;
      temperaturePointMarkerRef.current?.remove();
      temperaturePointMarkerRef.current = null;
    };
    map.on("click", handleMapClick);
    map.on("popupclose", clearPopupReference);
    return () => {
      map.off("click", handleMapClick);
      map.off("popupclose", clearPopupReference);
      temperatureRequestRef.current?.abort();
      temperatureRequestRef.current = null;
      temperaturePointMarkerRef.current?.remove();
      temperaturePointMarkerRef.current = null;
      if (temperaturePopupRef.current) map.closePopup(temperaturePopupRef.current);
      temperaturePopupRef.current = null;
    };
  }, [dataset, frame, language, north, south, temperaturePointLabels, temperatureUnit, east, west]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || dataset.layer !== "radar" || !frame || frame.renderMode !== "image-overlay" || !radarPointLabels) {
      return;
    }

    const handleMapClick = async (event: L.LeafletMouseEvent) => {
      if (radarPopupRef.current) map.closePopup(radarPopupRef.current);
      radarPointMarkerRef.current?.remove();
      const requestId = ++radarRequestRef.current;

      radarPointMarkerRef.current = L.circleMarker(event.latlng, {
        radius: 5,
        weight: 2,
        color: "hsl(var(--surface-raised))",
        fillColor: "hsl(var(--accent))",
        fillOpacity: 1,
        pane: "weatherObservations",
      }).addTo(map);

      const popup = L.popup({
        className: "weather-temperature-leaflet-popup",
        closeButton: true,
        maxWidth: 240,
        offset: [0, -7],
      })
        .setLatLng(event.latlng)
        .setContent(createPointPopupContent(radarPointLabels.loading))
        .openOn(map);
      radarPopupRef.current = popup;

      const formattedTime = new Intl.DateTimeFormat(language === "pl" ? "pl-PL" : "en-GB", {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Warsaw",
      }).format(new Date(frame.timestamp));
      const details = `${radarPointLabels.product} \u00b7 ${formattedTime}`;

      try {
        const image = imageOverlayRef.current?.getElement();
        if (!(image instanceof HTMLImageElement)) throw new Error("Radar image is unavailable.");
        await waitForImage(image);
        if (requestId !== radarRequestRef.current || radarPopupRef.current !== popup) return;

        const pixel = readRadarPixel(image, map, event.latlng, dataset.bounds);
        const reading = pixel ? decodeRadarPixel(dataset.product, pixel) : { status: "unavailable" as const };
        const value = formatRadarReading(dataset.product, reading, language, precipitationUnit);
        const primary = reading.status === "unavailable" || !value ? radarPointLabels.unavailable : value;
        popup.setContent(createPointPopupContent(primary, details));
      } catch {
        if (requestId !== radarRequestRef.current || radarPopupRef.current !== popup) return;
        popup.setContent(createPointPopupContent(radarPointLabels.unavailable, details));
      }
    };

    const clearPopupReference = (event: L.PopupEvent) => {
      if (radarPopupRef.current && event.popup !== radarPopupRef.current) return;
      radarPopupRef.current = null;
      radarRequestRef.current += 1;
      radarPointMarkerRef.current?.remove();
      radarPointMarkerRef.current = null;
    };

    map.on("click", handleMapClick);
    map.on("popupclose", clearPopupReference);
    return () => {
      map.off("click", handleMapClick);
      map.off("popupclose", clearPopupReference);
      radarRequestRef.current += 1;
      radarPointMarkerRef.current?.remove();
      radarPointMarkerRef.current = null;
      if (radarPopupRef.current) map.closePopup(radarPopupRef.current);
      radarPopupRef.current = null;
    };
  }, [dataset, frame, language, precipitationUnit, radarPointLabels]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || dataset.layer !== "wind" || !windField || !windPointLabels) return;

    const handleMapClick = (event: L.LeafletMouseEvent) => {
      if (windPopupRef.current) map.closePopup(windPopupRef.current);
      windPointMarkerRef.current?.remove();
      const vector = interpolateWindVector(windField, event.latlng.lng, event.latlng.lat);
      windPointMarkerRef.current = L.circleMarker(event.latlng, {
        radius: 5,
        weight: 2,
        color: "hsl(var(--surface-raised))",
        fillColor: "hsl(var(--accent))",
        fillOpacity: 1,
        pane: "weatherObservations",
      }).addTo(map);
      const time = new Intl.DateTimeFormat(language === "pl" ? "pl-PL" : "en-GB", {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Warsaw",
      }).format(new Date(windField.timestamp));
      const direction = vector ? getMeteorologicalWindDirection(vector.u, vector.v) : null;
      const details =
        direction === null
          ? `${windField.modelName} · ${time}`
          : `${Math.round(direction)}° ${getWindDirection(direction)} · ${windField.modelName} · ${time}`;
      const popup = L.popup({
        className: "weather-temperature-leaflet-popup",
        closeButton: true,
        maxWidth: 250,
        offset: [0, -7],
      })
        .setLatLng(event.latlng)
        .setContent(
          createPointPopupContent(
            vector ? formatWindSpeed(vector.speed, language, windSpeedUnit) : windPointLabels.unavailable,
            details,
          ),
        )
        .openOn(map);
      windPopupRef.current = popup;
    };

    const clearPopupReference = (event: L.PopupEvent) => {
      if (windPopupRef.current && event.popup !== windPopupRef.current) return;
      windPopupRef.current = null;
      windPointMarkerRef.current?.remove();
      windPointMarkerRef.current = null;
    };
    map.on("click", handleMapClick);
    map.on("popupclose", clearPopupReference);
    return () => {
      map.off("click", handleMapClick);
      map.off("popupclose", clearPopupReference);
      windPointMarkerRef.current?.remove();
      windPointMarkerRef.current = null;
      if (windPopupRef.current) map.closePopup(windPopupRef.current);
      windPopupRef.current = null;
    };
  }, [dataset, language, windField, windPointLabels, windSpeedUnit]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || dataset.renderMode !== "markers") return;
    const layer = L.layerGroup().addTo(map);
    observationLayerRef.current = layer;
    const attribution = dataset.source.attribution;
    if (attribution) map.attributionControl?.addAttribution(attribution);

    const primaryObservationId =
      centerLatitude !== null && centerLongitude !== null
        ? dataset.observations.reduce<{ id: string; distance: number } | null>((nearest, observation) => {
            const latitudeDistance = observation.latitude - centerLatitude;
            const longitudeDistance = observation.longitude - centerLongitude;
            const distance = latitudeDistance * latitudeDistance + longitudeDistance * longitudeDistance;
            return !nearest || distance < nearest.distance ? { id: observation.id, distance } : nearest;
          }, null)?.id
        : null;
    const { coldestId, hottestId } =
      dataset.product === "temperature"
        ? getTemperatureExtremeIds(dataset.observations)
        : { coldestId: null, hottestId: null };

    const renderObservations = () => {
      const viewport = map.getSize();
      const viewportCenter = viewport.divideBy(2);
      const visibleBounds = map.getBounds().pad(0.08);
      const horizontalMargin = dataset.product === "wind" ? 70 : 48;
      const verticalMargin = 24;
      const projected = dataset.observations.flatMap((observation) => {
        const location = L.latLng(observation.latitude, observation.longitude);
        if (!visibleBounds.contains(location)) return [];
        const point = map.latLngToContainerPoint(location);
        if (
          point.x < horizontalMargin ||
          point.x > viewport.x - horizontalMargin ||
          point.y < verticalMargin ||
          point.y > viewport.y - verticalMargin
        ) {
          return [];
        }
        return [
          {
            ...observation,
            x: point.x,
            y: point.y,
            distanceFromCenter: point.distanceTo(viewportCenter),
            isPrimary: observation.id === primaryObservationId,
            isPinned: observation.id === coldestId || observation.id === hottestId,
          },
        ];
      });
      const visibleObservations = selectCurrentObservationPoints(projected, viewport.x, map.getZoom(), dataset.product);

      layer.clearLayers();
      for (const observation of visibleObservations) {
        const measuredAt = observationMeasuredAt(observation, dataset.product);
        const measurementTime = measuredAt
          ? new Intl.DateTimeFormat(language === "pl" ? "pl-PL" : "en-GB", {
              dateStyle: "short",
              timeStyle: "short",
              timeZone: "Europe/Warsaw",
            }).format(new Date(measuredAt))
          : null;
        const marker = L.marker([observation.latitude, observation.longitude], {
          icon: createObservationIcon(
            observation,
            dataset.product,
            language,
            temperatureUnit,
            windSpeedUnit,
            observation.isPrimary,
            observation.id === coldestId ? "coldest" : observation.id === hottestId ? "hottest" : null,
            Boolean(onObservationSelect),
          ),
          keyboard: Boolean(onObservationSelect),
          opacity: opacityRef.current,
          pane: "weatherObservations",
          riseOnHover: true,
          title: observation.name,
        });
        const tooltip = document.createElement("span");
        tooltip.textContent = measurementTime ? `${observation.name} · ${measurementTime}` : observation.name;
        marker.bindTooltip(tooltip, { direction: "top", offset: [0, -18] });
        marker.addTo(layer);
        const markerElement = marker.getElement();
        if (markerElement && onObservationSelect) {
          markerElement.setAttribute("role", "link");
          markerElement.setAttribute("aria-label", getObservationDetailsLabel?.(observation.name) ?? observation.name);
          L.DomEvent.disableClickPropagation(markerElement);
          markerElement.addEventListener("click", () => onObservationSelect(observation.id));
          markerElement.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            onObservationSelect(observation.id);
          });
        }
      }
      markerRef.current?.bringToFront();
    };

    renderObservations();
    map.on("moveend zoomend resize", renderObservations);

    return () => {
      map.off("moveend zoomend resize", renderObservations);
      if (attribution) map.attributionControl?.removeAttribution(attribution);
      layer.remove();
      if (observationLayerRef.current === layer) observationLayerRef.current = null;
    };
  }, [
    centerLatitude,
    centerLongitude,
    dataset,
    getObservationDetailsLabel,
    language,
    onObservationSelect,
    temperatureUnit,
    windSpeedUnit,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || dataset.renderMode !== "geojson") return;

    const featureCollection = {
      type: "FeatureCollection" as const,
      features: dataset.features,
    };
    const layer = L.geoJSON(featureCollection as GeoJSON.FeatureCollection, {
      pane: "weatherWarnings",
      style: (feature) =>
        warningFeatureStyle(
          feature?.properties as WarningMapFeatureProperties,
          opacityRef.current,
          selectedWarningAreaId,
        ),
      onEachFeature: (feature, featureLayer) => {
        const properties = feature.properties as WarningMapFeatureProperties;
        if (properties.warningIds.length === 0) return;

        const label = getWarningAreaDetailsLabel?.(properties.name, properties.warningIds.length) ?? properties.name;
        const tooltip = document.createElement("span");
        tooltip.textContent = label;
        featureLayer.bindTooltip(tooltip, { direction: "top", sticky: true });
        if (!onWarningAreaSelect) return;
        featureLayer.on("click", () => onWarningAreaSelect(properties.id));
        featureLayer.once("add", () => {
          const element = (featureLayer as L.Path).getElement();
          if (!element) return;
          element.setAttribute("role", "button");
          element.setAttribute("tabindex", "0");
          element.setAttribute("aria-label", label);
          element.addEventListener("keydown", (event) => {
            const keyboardEvent = event as KeyboardEvent;
            if (keyboardEvent.key !== "Enter" && keyboardEvent.key !== " ") return;
            event.preventDefault();
            onWarningAreaSelect(properties.id);
          });
        });
      },
    }).addTo(map);
    warningLayerRef.current = layer;
    markerRef.current?.bringToFront();

    return () => {
      layer.remove();
      if (warningLayerRef.current === layer) warningLayerRef.current = null;
    };
  }, [dataset, getWarningAreaDetailsLabel, onWarningAreaSelect, selectedWarningAreaId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !needsAdministrativeBoundaryOverlay(dataset.layer)) return;
    const layer = new AdministrativeBoundaryLayer(dataset.layer).addTo(map);
    administrativeBoundaryLayerRef.current = layer;
    markerRef.current?.bringToFront();

    return () => {
      layer.remove();
      if (administrativeBoundaryLayerRef.current === layer) administrativeBoundaryLayerRef.current = null;
    };
  }, [dataset.layer]);

  useEffect(() => {
    opacityRef.current = layerOpacity;
    imageOverlayRef.current?.setOpacity(layerOpacity);
    tileOverlayRef.current?.setOpacity(layerOpacity);
    windSpeedLayerRef.current?.setOpacity(layerOpacity);
    if (!tileOverlayRef.current) pendingTileOverlayRef.current?.setOpacity(layerOpacity);
    observationLayerRef.current?.eachLayer((observationLayer) => {
      if (observationLayer instanceof L.Marker) observationLayer.setOpacity(layerOpacity);
    });
    warningLayerRef.current?.setStyle((feature) =>
      warningFeatureStyle(feature?.properties as WarningMapFeatureProperties, layerOpacity, selectedWarningAreaId),
    );
  }, [layerOpacity, selectedWarningAreaId]);

  return <div ref={containerRef} className={cn("weather-map-canvas size-full", className)} />;
}
