"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Crosshair,
  Info,
  Layers3,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
} from "lucide-react";
import { LazyWeatherMapCanvas } from "@/components/map/lazy-weather-map-canvas";
import { Button } from "@/components/ui/button";
import { useLightning } from "@/hooks/use-lightning";
import { useMeteoObservations } from "@/hooks/use-meteo-stations";
import { useRadar } from "@/hooks/use-radar";
import { useSatellite } from "@/hooks/use-satellite";
import { useWeatherStations } from "@/hooks/use-weather-stations";
import { DEFAULT_STATION_ID } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";
import { locateSynopStations } from "@/lib/location-utils";
import {
  createCurrentObservationDataset,
  CURRENT_OBSERVATION_PRODUCTS,
  getCurrentObservationProduct,
  getLightningProduct,
  getRadarProduct,
  getSatelliteProduct,
  isCurrentObservationProduct,
  isLightningProduct,
  isRadarProduct,
  isSatelliteProduct,
  LIGHTNING_PRODUCTS,
  RADAR_PRODUCTS,
  SATELLITE_BOUNDS,
  SATELLITE_PRODUCTS,
  WEATHER_MAP_LAYERS,
} from "@/lib/weather-map";
import { useWeatherStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type {
  CurrentObservationProductId,
  RadarProductId,
  SatelliteProductId,
  WeatherMapBounds,
  WeatherMapFrame,
  WeatherMapLayerId,
  WeatherMapProductId,
} from "@/types/weather-map";

const EMPTY_FRAMES: WeatherMapFrame[] = [];

function formatFrameTime(timestamp: string | undefined, locale: string) {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Warsaw",
  }).format(date);
}

function getCurrentFrame(frames: WeatherMapFrame[], timestamp: string | null) {
  if (!frames.length) return { frame: null, index: 0 };
  const index = timestamp ? frames.findIndex((frame) => frame.timestamp === timestamp) : -1;
  const resolvedIndex = index >= 0 ? index : frames.length - 1;
  return { frame: frames[resolvedIndex], index: resolvedIndex };
}

function isWithinBounds(coordinates: [number, number], bounds: WeatherMapBounds) {
  const [[south, west], [north, east]] = bounds;
  return coordinates[0] >= south && coordinates[0] <= north && coordinates[1] >= west && coordinates[1] <= east;
}

interface WeatherMapPageProps {
  initialLayer: WeatherMapLayerId;
  initialCurrentProduct: CurrentObservationProductId;
  initialRadarProduct: RadarProductId;
  initialSatelliteProduct: SatelliteProductId;
}

export function WeatherMapPage({
  initialLayer,
  initialCurrentProduct,
  initialRadarProduct,
  initialSatelliteProduct,
}: WeatherMapPageProps) {
  const router = useRouter();
  const { language, locale, t } = useI18n();
  const [layer, setLayer] = useState<WeatherMapLayerId>(initialLayer);
  const [currentProduct, setCurrentProduct] = useState<CurrentObservationProductId>(initialCurrentProduct);
  const [radarProduct, setRadarProduct] = useState<RadarProductId>(initialRadarProduct);
  const [satelliteProduct, setSatelliteProduct] = useState<SatelliteProductId>(initialSatelliteProduct);
  const [selectedTimestamp, setSelectedTimestamp] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [showOpacityControl, setShowOpacityControl] = useState(false);
  const [layerOpacity, setLayerOpacity] = useState<Record<WeatherMapLayerId, number>>({
    current: 100,
    radar: 82,
    satellite: 100,
    lightning: 100,
  });
  const [focusRequest, setFocusRequest] = useState(0);
  const radarQuery = useRadar(radarProduct, layer === "radar");
  const satelliteQuery = useSatellite(satelliteProduct, layer === "satellite");
  const lightningQuery = useLightning(layer === "lightning");
  const meteoQuery = useMeteoObservations();
  const currentData = useMemo(
    () => (meteoQuery.data ? createCurrentObservationDataset(meteoQuery.data, currentProduct) : undefined),
    [currentProduct, meteoQuery.data],
  );
  const activeRemoteQuery = layer === "radar" ? radarQuery : layer === "satellite" ? satelliteQuery : lightningQuery;
  const data = layer === "current" ? currentData : activeRemoteQuery.data;
  const isMapPending = layer === "current" ? meteoQuery.isPending : activeRemoteQuery.isPending;
  const isMapError = layer === "current" ? meteoQuery.isError : activeRemoteQuery.isError;
  const refetchMap = layer === "current" ? meteoQuery.refetch : activeRemoteQuery.refetch;
  const { data: stations } = useWeatherStations();
  const positions = useMemo(
    () =>
      (meteoQuery.data ?? []).map(({ name, latitude, longitude }) => ({
        name,
        latitude,
        longitude,
      })),
    [meteoQuery.data],
  );
  const selectedStationId = useWeatherStore((state) => state.selectedStationId);
  const selectedLocation = useWeatherStore((state) => state.selectedLocation);
  const temperatureUnit = useWeatherStore((state) => state.temperatureUnit);
  const windSpeedUnit = useWeatherStore((state) => state.windSpeedUnit);
  const selectedStation =
    stations?.find((station) => station.id === selectedStationId) ??
    stations?.find((station) => station.id === DEFAULT_STATION_ID) ??
    stations?.[0];
  const stationPosition = selectedStation
    ? locateSynopStations(stations ?? [], positions).find((station) => station.id === selectedStation.id)
    : null;
  const selectedCoordinates = selectedLocation
    ? ([selectedLocation.latitude, selectedLocation.longitude] as [number, number])
    : stationPosition
      ? ([stationPosition.latitude, stationPosition.longitude] as [number, number])
      : null;
  const mapCenter =
    selectedCoordinates &&
    (layer === "satellite"
      ? isWithinBounds(selectedCoordinates, data?.bounds ?? SATELLITE_BOUNDS)
      : selectedLocation?.region !== "GLOBAL")
      ? selectedCoordinates
      : null;
  const locationName = selectedLocation?.name ?? selectedStation?.name ?? null;
  const frames: WeatherMapFrame[] = data?.frames ?? EMPTY_FRAMES;
  const { frame, index: selectedFrameIndex } = useMemo(
    () => getCurrentFrame(frames, selectedTimestamp),
    [frames, selectedTimestamp],
  );
  const product =
    layer === "current"
      ? currentProduct
      : layer === "radar"
        ? radarProduct
        : layer === "satellite"
          ? satelliteProduct
          : "perun";
  const productDefinition =
    layer === "current"
      ? getCurrentObservationProduct(currentProduct)
      : layer === "radar"
        ? getRadarProduct(radarProduct)
        : layer === "satellite"
          ? getSatelliteProduct(satelliteProduct)
          : getLightningProduct("perun");
  const products =
    layer === "current"
      ? CURRENT_OBSERVATION_PRODUCTS
      : layer === "radar"
        ? RADAR_PRODUCTS
        : layer === "satellite"
          ? SATELLITE_PRODUCTS
          : LIGHTNING_PRODUCTS;
  const frameTime = formatFrameTime(frame?.timestamp, locale);
  const latestMeasurementTime =
    data?.layer === "current" ? formatFrameTime(data.latestMeasuredAt ?? undefined, locale) : null;
  const opacity = layerOpacity[layer];
  const coverageMessage =
    layer === "current" && selectedLocation?.region === "GLOBAL"
      ? t("map.coverage.current")
      : layer === "radar" && selectedLocation?.region === "GLOBAL"
        ? t("map.coverage.global")
        : layer === "lightning" && selectedLocation?.region === "GLOBAL"
          ? t("map.coverage.lightning")
          : layer === "satellite" && selectedCoordinates && !isWithinBounds(selectedCoordinates, SATELLITE_BOUNDS)
            ? t("map.coverage.satellite")
            : null;
  const openMeteoStation = useCallback(
    (observationId: string) => {
      router.push(`/station/meteo/${encodeURIComponent(observationId)}?product=${currentProduct}`);
    },
    [currentProduct, router],
  );
  const getObservationDetailsLabel = useCallback(
    (stationName: string) => t("map.current.openStation", { name: stationName }),
    [t],
  );

  useEffect(() => {
    if (!isPlaying || frames.length < 2) return;
    const timer = window.setInterval(
      () => {
        setSelectedTimestamp((currentTimestamp) => {
          const currentIndex = frames.findIndex((candidate) => candidate.timestamp === currentTimestamp);
          return frames[(currentIndex + 1 + frames.length) % frames.length].timestamp;
        });
      },
      layer === "satellite" ? 900 : 650,
    );
    return () => window.clearInterval(timer);
  }, [frames, isPlaying, layer]);

  useEffect(() => {
    if (!frame || frame.renderMode !== "image-overlay") return;
    for (const candidate of frames.slice(selectedFrameIndex + 1, selectedFrameIndex + 3)) {
      if (candidate.renderMode !== "image-overlay") continue;
      const image = new window.Image();
      image.src = candidate.imageUrl;
    }
  }, [frame, frames, selectedFrameIndex]);

  const selectLayer = (nextLayer: WeatherMapLayerId) => {
    if (nextLayer === layer) return;
    setLayer(nextLayer);
    setSelectedTimestamp(null);
    setIsPlaying(false);
    const nextProduct =
      nextLayer === "current"
        ? currentProduct
        : nextLayer === "radar"
          ? radarProduct
          : nextLayer === "satellite"
            ? satelliteProduct
            : "perun";
    router.replace(`/map?layer=${nextLayer}&product=${nextProduct}`, { scroll: false });
  };

  const selectProduct = (nextProduct: WeatherMapProductId) => {
    if (layer === "current") {
      if (!isCurrentObservationProduct(nextProduct)) return;
      setCurrentProduct(nextProduct);
    }
    if (layer === "radar" && isRadarProduct(nextProduct)) setRadarProduct(nextProduct);
    if (layer === "satellite" && isSatelliteProduct(nextProduct)) setSatelliteProduct(nextProduct);
    if (layer === "lightning" && !isLightningProduct(nextProduct)) return;
    setSelectedTimestamp(null);
    setIsPlaying(false);
    router.replace(`/map?layer=${layer}&product=${nextProduct}`, { scroll: false });
  };

  const selectFrame = (nextIndex: number) => {
    const nextFrame = frames[nextIndex];
    if (nextFrame) setSelectedTimestamp(nextFrame.timestamp);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-kicker">{t("map.section")}</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{t("map.title")}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{t("map.description")}</p>
        </div>
        {locationName && (
          <div className="flex items-center gap-2 text-sm text-muted">
            <Crosshair className="size-4 text-accent" aria-hidden="true" />
            <span>{locationName}</span>
          </div>
        )}
      </header>

      {coverageMessage && (
        <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/10 px-4 py-3 text-sm leading-6 text-warning">
          <Info className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <p>{coverageMessage}</p>
        </div>
      )}

      <div className="flex flex-col gap-4 border-y border-border/70 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <Layers3 className="size-4" aria-hidden="true" />
            <span>{t("map.layer")}</span>
          </div>
          <div
            className="inline-flex rounded-control border border-border/70 bg-surface p-1"
            role="tablist"
            aria-label={t("map.layer")}
          >
            {WEATHER_MAP_LAYERS.map((candidate) => {
              const active = layer === candidate.id;
              return (
                <button
                  key={candidate.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectLayer(candidate.id)}
                  className={cn(
                    "rounded-control px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active ? "bg-foreground text-background" : "text-muted hover:text-foreground",
                  )}
                >
                  {t(candidate.titleKey)}
                </button>
              );
            })}
          </div>
        </div>

        {products.length > 1 && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium text-muted">{t("map.product")}</span>
            <div
              className="flex min-w-0 flex-wrap rounded-control border border-border/70 bg-surface p-1"
              role="radiogroup"
              aria-label={t("map.product")}
            >
              {products.map((candidate) => {
                const active = product === candidate.id;
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => selectProduct(candidate.id)}
                    className={cn(
                      "rounded-control px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      active ? "bg-foreground text-background" : "text-muted hover:text-foreground",
                    )}
                  >
                    {t(candidate.titleKey)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="relative h-[51dvh] min-h-[400px] max-h-[430px] overflow-hidden rounded-panel border border-border/70 bg-surface shadow-card sm:h-[62dvh] sm:min-h-[500px] sm:max-h-[720px]">
        {data && (
          <LazyWeatherMapCanvas
            dataset={data}
            frame={frame}
            center={mapCenter}
            focusRequest={focusRequest}
            opacity={opacity / 100}
            language={language}
            temperatureUnit={temperatureUnit}
            windSpeedUnit={windSpeedUnit}
            onObservationSelect={data.layer === "current" ? openMeteoStation : undefined}
            getObservationDetailsLabel={data.layer === "current" ? getObservationDetailsLabel : undefined}
          />
        )}

        {isMapPending && !data && (
          <div className="absolute inset-0 grid place-items-center bg-surface">
            <div className="text-center">
              <RotateCcw className="mx-auto size-6 animate-spin text-accent" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">{t("map.loading")}</p>
            </div>
          </div>
        )}

        {isMapError && !data && (
          <div className="absolute inset-0 grid place-items-center bg-surface p-6 text-center">
            <div>
              <MapIcon className="mx-auto size-7 text-muted" aria-hidden="true" />
              <p className="mt-3 font-semibold">{t("map.error.title")}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{t("map.error.description")}</p>
              <Button type="button" variant="glass" className="mt-4" onClick={() => refetchMap()}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("common.retry")}
              </Button>
            </div>
          </div>
        )}

        {data && (
          <div className="absolute right-3 top-3 z-[500] flex gap-2">
            {mapCenter && (
              <Button
                type="button"
                variant="icon"
                className="size-10 bg-surface/95"
                aria-label={t("map.centerLocation")}
                onClick={() => setFocusRequest((request) => request + 1)}
              >
                <Crosshair className="size-4" aria-hidden="true" />
              </Button>
            )}
            <Button
              type="button"
              variant="icon"
              className="size-10 bg-surface/95"
              aria-label={showOpacityControl ? t("map.opacity.hide") : t("map.opacity.show")}
              aria-expanded={showOpacityControl}
              aria-controls="map-opacity-control"
              onClick={() => setShowOpacityControl((visible) => !visible)}
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </Button>
            {data.legendUrl && (
              <Button
                type="button"
                variant="icon"
                className="size-10 bg-surface/95"
                aria-label={showLegend ? t("map.legend.hide") : t("map.legend.show")}
                onClick={() => setShowLegend((visible) => !visible)}
              >
                <Info className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}

        {data && showOpacityControl && (
          <div
            id="map-opacity-control"
            className="absolute right-3 top-16 z-[500] w-56 rounded-card border border-border/70 bg-surface/95 p-3 shadow-card backdrop-blur-sm"
          >
            <div className="flex items-center justify-between gap-4 text-xs font-medium">
              <label htmlFor="map-layer-opacity">{t("map.opacity.title")}</label>
              <span className="tabular-nums text-muted">{opacity}%</span>
            </div>
            <input
              id="map-layer-opacity"
              type="range"
              min={10}
              max={100}
              step={1}
              value={opacity}
              onChange={(event) => {
                const nextOpacity = Number(event.target.value);
                setLayerOpacity((current) => ({ ...current, [layer]: nextOpacity }));
              }}
              className="mt-3 w-full accent-accent"
              aria-label={t("map.opacity.label")}
            />
          </div>
        )}

        {data?.legendUrl && showLegend && (
          <div className="absolute bottom-36 right-3 z-[500] rounded-card border border-border/70 bg-surface/95 p-2 shadow-soft sm:bottom-24">
            <div
              role="img"
              aria-label={
                data.unit
                  ? t("map.legend.label", { product: t(productDefinition.titleKey), unit: data.unit })
                  : t("map.legend.labelNoUnit", { product: t(productDefinition.titleKey) })
              }
              className={cn(
                "bg-contain bg-center bg-no-repeat",
                data.layer === "radar" ? "h-40 w-7 sm:h-64 sm:w-10" : "h-24 w-48 bg-white p-2 sm:h-32 sm:w-64",
              )}
              style={{ backgroundImage: `url(${data.legendUrl})` }}
            />
          </div>
        )}

        {data?.layer === "current" && data.observations.length === 0 && (
          <div className="pointer-events-none absolute inset-x-4 top-1/2 z-[500] -translate-y-1/2 text-center">
            <p className="mx-auto max-w-sm rounded-card border border-border/70 bg-surface/95 px-4 py-3 text-sm font-medium shadow-card">
              {t("map.current.empty")}
            </p>
          </div>
        )}

        {data?.layer === "current" && latestMeasurementTime && (
          <div className="absolute bottom-3 left-3 z-[500] rounded-control border border-border/70 bg-surface/95 px-3 py-2 text-xs font-medium shadow-soft backdrop-blur-sm">
            {t("map.current.latest", { date: latestMeasurementTime })}
          </div>
        )}

        {data && frames.length > 0 && (
          <div className="absolute inset-x-3 bottom-20 z-[500] rounded-card border border-border/70 bg-surface/95 p-3 shadow-card backdrop-blur-sm sm:bottom-3 sm:p-4">
            <div className="flex items-center gap-2 sm:gap-3">
              <Button
                type="button"
                variant="icon"
                className="size-9 shrink-0"
                disabled={frames.length < 2}
                aria-label={isPlaying ? t("map.timeline.pause") : t("map.timeline.play")}
                onClick={() => setIsPlaying((playing) => !playing)}
              >
                {isPlaying ? (
                  <Pause className="size-4" aria-hidden="true" />
                ) : (
                  <Play className="size-4" aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                variant="icon"
                className="hidden size-9 shrink-0 sm:inline-flex"
                disabled={selectedFrameIndex <= 0}
                aria-label={t("map.timeline.previous")}
                onClick={() => selectFrame(selectedFrameIndex - 1)}
              >
                <SkipBack className="size-4" aria-hidden="true" />
              </Button>
              <input
                type="range"
                min={0}
                max={Math.max(0, frames.length - 1)}
                value={selectedFrameIndex}
                onChange={(event) => {
                  setIsPlaying(false);
                  selectFrame(Number(event.target.value));
                }}
                className="min-w-0 flex-1 accent-accent"
                aria-label={t("map.timeline.label")}
              />
              <Button
                type="button"
                variant="icon"
                className="hidden size-9 shrink-0 sm:inline-flex"
                disabled={selectedFrameIndex >= frames.length - 1}
                aria-label={t("map.timeline.next")}
                onClick={() => selectFrame(selectedFrameIndex + 1)}
              >
                <SkipForward className="size-4" aria-hidden="true" />
              </Button>
              <div className="w-[5.5rem] shrink-0 text-right sm:w-28">
                <p className="text-xs font-semibold sm:text-sm">{frameTime ?? t("map.noTime")}</p>
                <p className="mt-0.5 text-[0.65rem] text-muted">
                  {data.unit ??
                    (data.layer === "satellite" ? t("map.satellite.sourceShort") : t("map.lightning.sourceShort"))}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 text-sm leading-6 text-muted sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-medium text-foreground">{t(productDefinition.titleKey)}</p>
          <p>{t(productDefinition.descriptionKey)}</p>
        </div>
        <p className="shrink-0">
          {t("map.source")}:{" "}
          <a
            href={data?.source.url ?? "https://meteo.imgw.pl/dyn/"}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
          >
            {data?.source.name ?? "IMGW-PIB"}
          </a>
        </p>
      </div>
    </div>
  );
}
