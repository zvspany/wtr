"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { AdministrativeBoundaryLayer } from "@/components/map/administrative-boundary-layer";
import { needsAdministrativeBoundaryOverlay } from "@/lib/weather-map-boundaries";
import { getTemperatureExtremeIds, selectCurrentObservationPoints } from "@/lib/weather-map-observations";
import { fetchTemperaturePoint } from "@/lib/weather-map-api";
import { cn } from "@/lib/utils";
import { formatTemperature, formatWindSpeed } from "@/lib/weather-utils";
import type { Language } from "@/lib/i18n";
import type { MeteoObservation } from "@/types/imgw";
import type { TemperatureUnit, WindSpeedUnit } from "@/types/units";
import type { WarningMapFeatureProperties, WeatherMapDataset, WeatherMapFrame } from "@/types/weather-map";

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
  onObservationSelect?: (observationId: string) => void;
  getObservationDetailsLabel?: (stationName: string) => string;
  selectedWarningAreaId?: string | null;
  onWarningAreaSelect?: (areaId: string) => void;
  getWarningAreaDetailsLabel?: (areaName: string, warningCount: number) => string;
  temperaturePointLabels?: {
    loading: string;
    error: string;
  };
  className?: string;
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
  onObservationSelect,
  getObservationDetailsLabel,
  selectedWarningAreaId = null,
  onWarningAreaSelect,
  getWarningAreaDetailsLabel,
  temperaturePointLabels,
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
  const markerRef = useRef<L.CircleMarker | null>(null);
  const temperaturePointMarkerRef = useRef<L.CircleMarker | null>(null);
  const temperaturePopupRef = useRef<L.Popup | null>(null);
  const temperatureRequestRef = useRef<AbortController | null>(null);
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
      observationLayerRef.current = null;
      warningLayerRef.current = null;
      administrativeBoundaryLayerRef.current = null;
      markerRef.current = null;
      temperaturePointMarkerRef.current = null;
      temperaturePopupRef.current = null;
      temperatureRequestRef.current?.abort();
      temperatureRequestRef.current = null;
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
    const map = mapRef.current;
    if (!map || dataset.layer !== "temperature" || !frame || !temperaturePointLabels) return;

    const createPopupContent = (primary: string, secondary?: string) => {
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
    };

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
        .setContent(createPopupContent(temperaturePointLabels.loading))
        .openOn(map);
      temperaturePopupRef.current = popup;

      if (!withinBounds) {
        popup.setContent(createPopupContent(temperaturePointLabels.error));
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
          createPopupContent(
            formatTemperature(result.temperatureC, language, temperatureUnit),
            `${result.modelName} · ${formattedTime}`,
          ),
        );
      } catch {
        if (controller.signal.aborted || temperaturePopupRef.current !== popup) return;
        popup.setContent(createPopupContent(temperaturePointLabels.error));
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
