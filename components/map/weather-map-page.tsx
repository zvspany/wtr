"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Crosshair, Info, Layers3, Map as MapIcon, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { LazyRadarMapCanvas } from "@/components/map/lazy-radar-map-canvas";
import { Button } from "@/components/ui/button";
import { useMeteoStationPositions } from "@/hooks/use-meteo-stations";
import { useRadar } from "@/hooks/use-radar";
import { useWeatherStations } from "@/hooks/use-weather-stations";
import { DEFAULT_STATION_ID } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";
import { locateSynopStations } from "@/lib/location-utils";
import { getRadarProduct, RADAR_PRODUCTS, WEATHER_MAP_LAYERS } from "@/lib/weather-map";
import { useWeatherStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { RadarProductId, WeatherMapFrame } from "@/types/weather-map";

const FRAME_DURATION_MS = 650;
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

export function WeatherMapPage({ initialProduct }: { initialProduct: RadarProductId }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [product, setProduct] = useState<RadarProductId>(initialProduct);
  const [selectedTimestamp, setSelectedTimestamp] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [focusRequest, setFocusRequest] = useState(0);
  const { data, isPending, isError, refetch } = useRadar(product);
  const { data: stations } = useWeatherStations();
  const { data: positions = [] } = useMeteoStationPositions();
  const selectedStationId = useWeatherStore((state) => state.selectedStationId);
  const selectedLocation = useWeatherStore((state) => state.selectedLocation);
  const selectedStation =
    stations?.find((station) => station.id === selectedStationId) ??
    stations?.find((station) => station.id === DEFAULT_STATION_ID) ??
    stations?.[0];
  const stationPosition = selectedStation
    ? locateSynopStations(stations ?? [], positions).find((station) => station.id === selectedStation.id)
    : null;
  const localCoordinates = selectedLocation
    ? selectedLocation.region === "PL"
      ? ([selectedLocation.latitude, selectedLocation.longitude] as [number, number])
      : null
    : stationPosition
      ? ([stationPosition.latitude, stationPosition.longitude] as [number, number])
      : null;
  const locationName = selectedLocation?.name ?? selectedStation?.name ?? null;
  const frames = data?.frames ?? EMPTY_FRAMES;
  const { frame, index: selectedFrameIndex } = useMemo(
    () => getCurrentFrame(frames, selectedTimestamp),
    [frames, selectedTimestamp],
  );
  const productDefinition = getRadarProduct(product);
  const frameTime = formatFrameTime(frame?.timestamp, locale);

  useEffect(() => {
    if (!isPlaying || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setSelectedTimestamp((currentTimestamp) => {
        const currentIndex = frames.findIndex((candidate) => candidate.timestamp === currentTimestamp);
        return frames[(currentIndex + 1 + frames.length) % frames.length].timestamp;
      });
    }, FRAME_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [frames, isPlaying]);

  useEffect(() => {
    if (!frame || !frames.length) return;
    for (const candidate of frames.slice(selectedFrameIndex + 1, selectedFrameIndex + 3)) {
      const image = new window.Image();
      image.src = candidate.imageUrl;
    }
  }, [frame, frames, selectedFrameIndex]);

  const selectProduct = (nextProduct: RadarProductId) => {
    setProduct(nextProduct);
    setSelectedTimestamp(null);
    setIsPlaying(false);
    router.replace(`/map?layer=radar&product=${nextProduct}`, { scroll: false });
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

      {selectedLocation?.region === "GLOBAL" && (
        <div className="flex items-start gap-2 rounded-card border border-warning/25 bg-warning/10 px-4 py-3 text-sm leading-6 text-warning">
          <Info className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <p>{t("map.coverage.global")}</p>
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
            {WEATHER_MAP_LAYERS.map((layer) => (
              <button
                key={layer.id}
                type="button"
                role="tab"
                aria-selected="true"
                className="rounded-control bg-foreground px-4 py-2 text-sm font-medium text-background"
              >
                {t(layer.titleKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-medium text-muted">{t("map.product")}</span>
          <div
            className="inline-flex rounded-control border border-border/70 bg-surface p-1"
            role="radiogroup"
            aria-label={t("map.product")}
          >
            {RADAR_PRODUCTS.map((candidate) => {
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
      </div>

      <div className="relative h-[51dvh] min-h-[400px] max-h-[430px] overflow-hidden rounded-panel border border-border/70 bg-surface shadow-card sm:h-[62dvh] sm:min-h-[500px] sm:max-h-[720px]">
        {data && (
          <LazyRadarMapCanvas
            frame={frame}
            bounds={data.bounds}
            center={localCoordinates}
            focusRequest={focusRequest}
          />
        )}

        {isPending && !data && (
          <div className="absolute inset-0 grid place-items-center bg-surface">
            <div className="text-center">
              <RotateCcw className="mx-auto size-6 animate-spin text-accent" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">{t("map.loading")}</p>
            </div>
          </div>
        )}

        {isError && !data && (
          <div className="absolute inset-0 grid place-items-center bg-surface p-6 text-center">
            <div>
              <MapIcon className="mx-auto size-7 text-muted" aria-hidden="true" />
              <p className="mt-3 font-semibold">{t("map.error.title")}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{t("map.error.description")}</p>
              <Button type="button" variant="glass" className="mt-4" onClick={() => refetch()}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("common.retry")}
              </Button>
            </div>
          </div>
        )}

        {data && (
          <div className="absolute right-3 top-3 z-[500] flex gap-2">
            {localCoordinates && (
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
              aria-label={showLegend ? t("map.legend.hide") : t("map.legend.show")}
              onClick={() => setShowLegend((visible) => !visible)}
            >
              <Info className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}

        {data && showLegend && (
          <div className="absolute bottom-36 right-3 z-[500] rounded-card border border-border/70 bg-surface/95 p-2 shadow-soft sm:bottom-24">
            <div
              role="img"
              aria-label={t("map.legend.label", { product: t(productDefinition.titleKey), unit: data.unit })}
              className="h-40 w-7 bg-contain bg-center bg-no-repeat sm:h-64 sm:w-10"
              style={{ backgroundImage: `url(${data.legendUrl})` }}
            />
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
                <p className="mt-0.5 text-[0.65rem] text-muted">{data.unit}</p>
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
            href={data?.source.url ?? "https://meteo.imgw.pl/dyn/?group=radar"}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
          >
            IMGW-PIB
          </a>
        </p>
      </div>
    </div>
  );
}
