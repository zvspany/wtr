"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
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
  Wind,
} from "lucide-react";
import { MapLayerSheet } from "@/components/map/map-layer-sheet";
import { MapProductSelector } from "@/components/map/map-product-selector";
import { LazyWeatherMapCanvas } from "@/components/map/lazy-weather-map-canvas";
import { WarningDetailsSheet } from "@/components/map/warning-details-sheet";
import { useConnectionStatus } from "@/components/layout/connection-status-provider";
import { OfflineDataNotice } from "@/components/states/offline-data-notice";
import { Button } from "@/components/ui/button";
import { useLightning } from "@/hooks/use-lightning";
import { useMeteoObservations } from "@/hooks/use-meteo-stations";
import { useRadar } from "@/hooks/use-radar";
import { useSatellite } from "@/hooks/use-satellite";
import { useTemperatureMap } from "@/hooks/use-temperature-map";
import { useWindField, useWindMap } from "@/hooks/use-wind-map";
import { useWeatherStations } from "@/hooks/use-weather-stations";
import { useWarningAreas } from "@/hooks/use-warning-areas";
import { useWarnings } from "@/hooks/use-warnings";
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
  getTimelineNowPosition,
  getWarningMapProduct,
  isCurrentObservationProduct,
  isLightningProduct,
  isRadarProduct,
  isSatelliteProduct,
  LIGHTNING_PRODUCTS,
  RADAR_PRODUCTS,
  SATELLITE_BOUNDS,
  SATELLITE_PRODUCTS,
  WARNING_MAP_PRODUCTS,
  WEATHER_MAP_LAYERS,
} from "@/lib/weather-map";
import { getTemperatureModel, isTemperatureModel, TEMPERATURE_MODELS } from "@/lib/weather-map-temperature";
import { getWindModel, isWindModel, WIND_MODELS, WIND_SPEED_COLOR_STOPS } from "@/lib/weather-map-wind";
import { getProvinceForSelection } from "@/lib/provinces";
import {
  buildWarningMapDataset,
  countWarningMapAreas,
  isWarningMapProduct,
  WARNING_MAP_FILTERS,
} from "@/lib/weather-warning-map";
import { useWeatherStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { formatTemperature, formatWindSpeed, getWindSpeedUnitLabel } from "@/lib/weather-utils";
import type {
  CurrentObservationProductId,
  RadarProductId,
  SatelliteProductId,
  TemperatureModelId,
  WindModelId,
  WeatherMapBounds,
  WeatherMapFrame,
  WeatherMapLayerId,
  WeatherMapProductId,
  WeatherMapWindFrame,
  WarningMapFeature,
  WarningMapFilterId,
  WarningMapProductId,
} from "@/types/weather-map";
import type { TranslationKey } from "@/lib/i18n";

const EMPTY_FRAMES: WeatherMapFrame[] = [];

const WARNING_FILTER_LABELS = {
  all: "map.warnings.filters.all",
  province: "map.warnings.filters.province",
  heat: "map.warnings.filters.heat",
  storms: "map.warnings.filters.storms",
  "level-2": "map.warnings.filters.level2",
  drought: "map.warnings.filters.drought",
  "level-1": "map.warnings.filters.level1",
} as const satisfies Record<WarningMapFilterId, TranslationKey>;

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

function getCurrentFrame(frames: WeatherMapFrame[], timestamp: string | null, preferCurrentForecast = false) {
  if (!frames.length) return { frame: null, index: 0 };
  const index = timestamp ? frames.findIndex((frame) => frame.timestamp === timestamp) : -1;
  const currentForecastIndex = preferCurrentForecast
    ? frames.findIndex((frame) => Date.parse(frame.timestamp) >= Date.now())
    : -1;
  const resolvedIndex = index >= 0 ? index : currentForecastIndex >= 0 ? currentForecastIndex : frames.length - 1;
  return { frame: frames[resolvedIndex], index: resolvedIndex };
}

function isWithinBounds(coordinates: [number, number], bounds: WeatherMapBounds) {
  const [[south, west], [north, east]] = bounds;
  return coordinates[0] >= south && coordinates[0] <= north && coordinates[1] >= west && coordinates[1] <= east;
}

function TemperatureLegend({
  legendUrl,
  language,
  temperatureUnit,
}: {
  legendUrl: string;
  language: "pl" | "en";
  temperatureUnit: "c" | "f";
}) {
  const values = [40, 30, 25, 20, 15, 10, 5, 0, -5, -10, -15, -20, -25, -30];
  return (
    <div className="flex h-64 items-stretch gap-2" aria-hidden="true">
      <div className="w-4 overflow-hidden rounded-sm">
        <div
          className="h-full w-8 bg-left bg-no-repeat"
          style={{ backgroundImage: `url(${legendUrl})`, backgroundSize: "30px 253px" }}
        />
      </div>
      <div className="flex flex-col justify-between text-[0.65rem] font-semibold leading-none text-foreground">
        {values.map((value) => (
          <span key={value}>{formatTemperature(value, language, temperatureUnit)}</span>
        ))}
      </div>
    </div>
  );
}

function WindLegend({
  language,
  windSpeedUnit,
}: {
  language: "pl" | "en";
  windSpeedUnit: "ms" | "kmh" | "mph" | "kt" | "bft";
}) {
  const values = [45, 35, 25, 18, 12, 7, 3, 0];
  const gradient = `linear-gradient(to top, ${WIND_SPEED_COLOR_STOPS.map(
    (stop) => `rgb(${stop.color.join(" ")}) ${(stop.speed / 45) * 100}%`,
  ).join(", ")})`;
  return (
    <div className="flex h-56 items-stretch gap-2" aria-hidden="true">
      <div className="w-4 rounded-sm" style={{ background: gradient }} />
      <div className="flex flex-col justify-between text-[0.65rem] font-semibold leading-none text-foreground">
        {values.map((value) => (
          <span key={value}>{formatWindSpeed(value, language, windSpeedUnit)}</span>
        ))}
      </div>
    </div>
  );
}

interface WeatherMapPageProps {
  initialLayer: WeatherMapLayerId;
  initialCurrentProduct: CurrentObservationProductId;
  initialTemperatureModel: TemperatureModelId;
  initialWindModel: WindModelId;
  initialRadarProduct: RadarProductId;
  initialSatelliteProduct: SatelliteProductId;
  initialWarningProduct: WarningMapProductId;
  initialWarningFilter: WarningMapFilterId;
}

export function WeatherMapPage({
  initialLayer,
  initialCurrentProduct,
  initialTemperatureModel,
  initialWindModel,
  initialRadarProduct,
  initialSatelliteProduct,
  initialWarningProduct,
  initialWarningFilter,
}: WeatherMapPageProps) {
  const router = useRouter();
  const { language, locale, t } = useI18n();
  const [layer, setLayer] = useState<WeatherMapLayerId>(initialLayer);
  const [currentProduct, setCurrentProduct] = useState<CurrentObservationProductId>(initialCurrentProduct);
  const [temperatureModel, setTemperatureModel] = useState<TemperatureModelId>(initialTemperatureModel);
  const [windModel, setWindModel] = useState<WindModelId>(initialWindModel);
  const [radarProduct, setRadarProduct] = useState<RadarProductId>(initialRadarProduct);
  const [satelliteProduct, setSatelliteProduct] = useState<SatelliteProductId>(initialSatelliteProduct);
  const [warningProduct, setWarningProduct] = useState<WarningMapProductId>(initialWarningProduct);
  const [warningFilter, setWarningFilter] = useState<WarningMapFilterId>(initialWarningFilter);
  const [selectedWarningAreaId, setSelectedWarningAreaId] = useState<string | null>(null);
  const [selectedWarningReferenceTime, setSelectedWarningReferenceTime] = useState(0);
  const [selectedTimestamp, setSelectedTimestamp] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [windAnimationEnabled, setWindAnimationEnabled] = useState(true);
  const [windViewportBounds, setWindViewportBounds] = useState<WeatherMapBounds | null>(null);
  const [showLegend, setShowLegend] = useState(true);
  const [showMapInfo, setShowMapInfo] = useState(false);
  const [showLayerPicker, setShowLayerPicker] = useState(false);
  const activeLayerTabRef = useRef<HTMLButtonElement>(null);
  const [showOpacityControl, setShowOpacityControl] = useState(false);
  const [layerOpacity, setLayerOpacity] = useState<Record<WeatherMapLayerId, number>>({
    current: 100,
    temperature: 82,
    wind: 86,
    radar: 82,
    satellite: 100,
    lightning: 100,
    warnings: 72,
  });
  const [focusRequest, setFocusRequest] = useState(0);
  const radarQuery = useRadar(radarProduct, layer === "radar");
  const satelliteQuery = useSatellite(satelliteProduct, layer === "satellite");
  const lightningQuery = useLightning(layer === "lightning");
  const warningsQuery = useWarnings(layer === "warnings");
  const warningAreasQuery = useWarningAreas(warningProduct, layer === "warnings");
  const meteoQuery = useMeteoObservations();
  const { isUnverified } = useConnectionStatus();
  const selectedStationId = useWeatherStore((state) => state.selectedStationId);
  const selectedLocation = useWeatherStore((state) => state.selectedLocation);
  const temperatureUnit = useWeatherStore((state) => state.temperatureUnit);
  const windSpeedUnit = useWeatherStore((state) => state.windSpeedUnit);
  const precipitationUnit = useWeatherStore((state) => state.precipitationUnit);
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
  const temperatureQuery = useTemperatureMap(temperatureModel, selectedCoordinates, layer === "temperature");
  const windQuery = useWindMap(windModel, selectedCoordinates, windViewportBounds, layer === "wind");
  const windFrames = useMemo(() => windQuery.data?.frames ?? [], [windQuery.data?.frames]);
  const selectedWindFrame = useMemo(
    () => getCurrentFrame(windFrames, selectedTimestamp, true).frame as WeatherMapWindFrame | null,
    [selectedTimestamp, windFrames],
  );
  const windFieldModel =
    windQuery.requestModel === "gfs" && windQuery.data?.model !== "gfs" ? null : (windQuery.data?.model ?? null);
  const windFieldQuery = useWindField(
    windFieldModel,
    selectedWindFrame,
    windViewportBounds,
    layer === "wind",
    windFrames,
  );
  const selectedProvince =
    selectedLocation?.region === "GLOBAL"
      ? null
      : getProvinceForSelection(selectedLocation?.province, selectedStationId ?? DEFAULT_STATION_ID);
  const currentData = useMemo(
    () => (meteoQuery.data ? createCurrentObservationDataset(meteoQuery.data, currentProduct) : undefined),
    [currentProduct, meteoQuery.data],
  );
  const warningData = useMemo(
    () =>
      warningAreasQuery.data && warningsQuery.data
        ? buildWarningMapDataset({
            geometry: warningAreasQuery.data,
            warnings: warningsQuery.data,
            product: warningProduct,
            filter: warningFilter,
            province: selectedProvince,
          })
        : undefined,
    [selectedProvince, warningAreasQuery.data, warningFilter, warningProduct, warningsQuery.data],
  );
  const remoteQuery =
    layer === "temperature"
      ? temperatureQuery
      : layer === "wind"
        ? windQuery
        : layer === "radar"
          ? radarQuery
          : layer === "satellite"
            ? satelliteQuery
            : layer === "lightning"
              ? lightningQuery
              : null;
  const data = layer === "current" ? currentData : layer === "warnings" ? warningData : remoteQuery?.data;
  const isMapPending =
    layer === "current"
      ? meteoQuery.isPending
      : layer === "warnings"
        ? warningAreasQuery.isPending || warningsQuery.isPending
        : layer === "wind"
          ? windQuery.isPending
          : Boolean(remoteQuery?.isPending);
  const isMapError =
    layer === "current"
      ? meteoQuery.isError
      : layer === "warnings"
        ? warningAreasQuery.isError || warningsQuery.isError
        : layer === "wind"
          ? windQuery.isError || (windFieldQuery.isError && !windFieldQuery.data)
          : Boolean(remoteQuery?.isError);
  const refetchMap = () => {
    if (layer === "current") return meteoQuery.refetch();
    if (layer === "warnings") return Promise.all([warningAreasQuery.refetch(), warningsQuery.refetch()]);
    if (layer === "wind") return Promise.all([windQuery.refetch(), windFieldQuery.refetch()]);
    return remoteQuery?.refetch();
  };
  const mapCenter =
    selectedCoordinates &&
    (layer === "temperature" || layer === "wind"
      ? isWithinBounds(selectedCoordinates, data?.bounds ?? SATELLITE_BOUNDS)
      : layer === "satellite"
        ? isWithinBounds(selectedCoordinates, data?.bounds ?? SATELLITE_BOUNDS)
        : selectedLocation?.region !== "GLOBAL")
      ? selectedCoordinates
      : null;
  const locationName = selectedLocation?.name ?? selectedStation?.name ?? null;
  const frames: WeatherMapFrame[] = data?.frames ?? EMPTY_FRAMES;
  const { frame, index: selectedFrameIndex } = useMemo(
    () => getCurrentFrame(frames, selectedTimestamp, layer === "temperature" || layer === "wind"),
    [frames, layer, selectedTimestamp],
  );
  const product =
    layer === "current"
      ? currentProduct
      : layer === "temperature"
        ? temperatureModel
        : layer === "wind"
          ? windModel
          : layer === "radar"
            ? radarProduct
            : layer === "satellite"
              ? satelliteProduct
              : layer === "warnings"
                ? warningProduct
                : "perun";
  const productDefinition =
    layer === "current"
      ? getCurrentObservationProduct(currentProduct)
      : layer === "temperature"
        ? getTemperatureModel(temperatureModel)
        : layer === "wind"
          ? getWindModel(windModel)
          : layer === "radar"
            ? getRadarProduct(radarProduct)
            : layer === "satellite"
              ? getSatelliteProduct(satelliteProduct)
              : layer === "warnings"
                ? getWarningMapProduct(warningProduct)
                : getLightningProduct("perun");
  const layerDefinition = WEATHER_MAP_LAYERS.find((candidate) => candidate.id === layer) ?? WEATHER_MAP_LAYERS[0];
  const products =
    layer === "current"
      ? CURRENT_OBSERVATION_PRODUCTS
      : layer === "temperature"
        ? TEMPERATURE_MODELS
        : layer === "wind"
          ? WIND_MODELS
          : layer === "radar"
            ? RADAR_PRODUCTS
            : layer === "satellite"
              ? SATELLITE_PRODUCTS
              : layer === "warnings"
                ? WARNING_MAP_PRODUCTS
                : LIGHTNING_PRODUCTS;
  const frameTime = formatFrameTime(frame?.timestamp, locale);
  const activeWindField =
    data?.layer === "wind" &&
    windFieldQuery.data?.model === data.model &&
    windFieldQuery.data.timestamp === frame?.timestamp
      ? windFieldQuery.data
      : null;
  const nowPosition = currentTime === null ? null : getTimelineNowPosition(frames, currentTime);
  const latestMeasurementTime =
    data?.layer === "current" ? formatFrameTime(data.latestMeasuredAt ?? undefined, locale) : null;
  const opacity = layerOpacity[layer];
  const coverageMessage =
    layer === "current" && selectedLocation?.region === "GLOBAL"
      ? t("map.coverage.current")
      : layer === "temperature" &&
          selectedCoordinates &&
          data?.layer === "temperature" &&
          !isWithinBounds(selectedCoordinates, data.bounds)
        ? t("map.coverage.temperature", { model: data.modelName })
        : layer === "wind" &&
            selectedCoordinates &&
            data?.layer === "wind" &&
            !isWithinBounds(selectedCoordinates, data.bounds)
          ? t("map.coverage.wind", { model: data.modelName })
          : layer === "radar" && selectedLocation?.region === "GLOBAL"
            ? t("map.coverage.global")
            : layer === "lightning" && selectedLocation?.region === "GLOBAL"
              ? t("map.coverage.lightning")
              : layer === "warnings" && selectedLocation?.region === "GLOBAL"
                ? t("map.coverage.warnings")
                : layer === "satellite" && selectedCoordinates && !isWithinBounds(selectedCoordinates, SATELLITE_BOUNDS)
                  ? t("map.coverage.satellite")
                  : null;
  const warningFilterCounts = useMemo(() => {
    const geometry = warningAreasQuery.data;
    const warnings = warningsQuery.data;
    if (!geometry || !warnings) return new Map<WarningMapFilterId, number>();
    return new Map(
      WARNING_MAP_FILTERS[warningProduct].map((filter) => [
        filter,
        countWarningMapAreas(
          buildWarningMapDataset({
            geometry,
            warnings,
            product: warningProduct,
            filter,
            province: selectedProvince,
          }),
        ),
      ]),
    );
  }, [selectedProvince, warningAreasQuery.data, warningProduct, warningsQuery.data]);
  const selectedWarningArea =
    warningData?.features.find((feature) => feature.properties.id === selectedWarningAreaId) ?? null;
  const selectedAreaWarnings = selectedWarningArea
    ? selectedWarningArea.properties.warningIds.flatMap(
        (id) => warningData?.warnings.find((warning) => warning.id === id) ?? [],
      )
    : [];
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
  const getWarningAreaDetailsLabel = useCallback(
    (areaName: string, warningCount: number) => t("map.warnings.openArea", { name: areaName, count: warningCount }),
    [t],
  );

  const closeWarningDetails = useCallback(() => setSelectedWarningAreaId(null), []);
  const closeLayerPicker = useCallback(() => setShowLayerPicker(false), []);
  const selectWarningArea = useCallback((areaId: string) => {
    setSelectedWarningReferenceTime(Date.now());
    setSelectedWarningAreaId(areaId);
  }, []);

  useEffect(() => {
    activeLayerTabRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [layer]);

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now());
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") updateCurrentTime();
    };
    updateCurrentTime();
    const timer = window.setInterval(updateCurrentTime, 60_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || frames.length < 2) return;
    const timer = window.setInterval(
      () => {
        setSelectedTimestamp((currentTimestamp) => {
          const currentIndex = frames.findIndex((candidate) => candidate.timestamp === currentTimestamp);
          return frames[(currentIndex + 1 + frames.length) % frames.length].timestamp;
        });
      },
      layer === "wind" ? 1_500 : layer === "satellite" ? 900 : 650,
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
        : nextLayer === "temperature"
          ? temperatureModel
          : nextLayer === "wind"
            ? windModel
            : nextLayer === "radar"
              ? radarProduct
              : nextLayer === "satellite"
                ? satelliteProduct
                : nextLayer === "warnings"
                  ? warningProduct
                  : "perun";
    setSelectedWarningAreaId(null);
    setShowMapInfo(false);
    setShowOpacityControl(false);
    const filterParameter = nextLayer === "warnings" ? `&filter=${warningFilter}` : "";
    router.replace(`/map?layer=${nextLayer}&product=${nextProduct}${filterParameter}`, { scroll: false });
  };

  const selectProduct = (nextProduct: WeatherMapProductId) => {
    if (layer === "current") {
      if (!isCurrentObservationProduct(nextProduct)) return;
      setCurrentProduct(nextProduct);
    }
    if (layer === "temperature") {
      if (!isTemperatureModel(nextProduct)) return;
      setTemperatureModel(nextProduct);
    }
    if (layer === "wind") {
      if (!isWindModel(nextProduct)) return;
      setWindModel(nextProduct);
    }
    if (layer === "radar" && isRadarProduct(nextProduct)) setRadarProduct(nextProduct);
    if (layer === "satellite" && isSatelliteProduct(nextProduct)) setSatelliteProduct(nextProduct);
    if (layer === "lightning" && !isLightningProduct(nextProduct)) return;
    if (layer === "warnings") {
      if (!isWarningMapProduct(nextProduct)) return;
      setWarningProduct(nextProduct);
      setWarningFilter("all");
      setSelectedWarningAreaId(null);
    }
    setSelectedTimestamp(null);
    setIsPlaying(false);
    setShowMapInfo(false);
    const filterParameter = layer === "warnings" ? "&filter=all" : "";
    router.replace(`/map?layer=${layer}&product=${nextProduct}${filterParameter}`, { scroll: false });
  };

  const selectWarningFilter = (nextFilter: WarningMapFilterId) => {
    if (nextFilter === warningFilter || !WARNING_MAP_FILTERS[warningProduct].includes(nextFilter)) return;
    if (nextFilter === "province" && !selectedProvince) return;
    setWarningFilter(nextFilter);
    setSelectedWarningAreaId(null);
    router.replace(`/map?layer=warnings&product=${warningProduct}&filter=${nextFilter}`, { scroll: false });
  };

  const selectFrame = (nextIndex: number) => {
    const nextFrame = frames[nextIndex];
    if (nextFrame) setSelectedTimestamp(nextFrame.timestamp);
  };

  return (
    <div className="h-full md:space-y-5">
      <header className="hidden flex-col gap-3 md:flex md:flex-row md:items-end md:justify-between">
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
        <div className="hidden items-start gap-2 rounded-card border border-warning/25 bg-warning/10 px-4 py-3 text-sm leading-6 text-warning md:flex">
          <Info className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <p>{coverageMessage}</p>
        </div>
      )}

      {layer === "warnings" && isUnverified && warningData && (
        <div className="hidden md:block">
          <OfflineDataNotice
            title={t("map.warnings.offline.title")}
            description={t("map.warnings.offline.description")}
            fetchedAt={warningsQuery.fetchedAt}
            compact
          />
        </div>
      )}

      <div className="hidden flex-col gap-4 border-y border-border/70 py-4 md:flex lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <Layers3 className="size-4" aria-hidden="true" />
            <span>{t("map.layer")}</span>
          </div>
          <div
            className="weather-scrollbar flex max-w-full overflow-x-auto rounded-control border border-border/70 bg-surface p-1"
            role="tablist"
            aria-label={t("map.layer")}
          >
            {WEATHER_MAP_LAYERS.map((candidate) => {
              const active = layer === candidate.id;
              return (
                <button
                  key={candidate.id}
                  ref={active ? activeLayerTabRef : undefined}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectLayer(candidate.id)}
                  className={cn(
                    "shrink-0 rounded-control px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active ? "bg-foreground text-background" : "text-muted hover:text-foreground",
                  )}
                >
                  {t(candidate.titleKey)}
                </button>
              );
            })}
          </div>
        </div>

        {products.length > 1 && layer !== "warnings" && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium text-muted">
              {t(layer === "temperature" || layer === "wind" ? "map.model" : "map.product")}
            </span>
            <MapProductSelector
              products={products}
              activeProduct={product}
              label={t(layer === "temperature" || layer === "wind" ? "map.model" : "map.product")}
              onSelect={selectProduct}
            />
          </div>
        )}
      </div>

      <div className="relative h-full min-h-0 overflow-hidden rounded-panel border border-border/70 bg-surface shadow-card md:h-[62dvh] md:min-h-[500px] md:max-h-[720px]">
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
            precipitationUnit={precipitationUnit}
            windField={activeWindField}
            windAnimationEnabled={windAnimationEnabled}
            onViewportChange={data.layer === "wind" ? setWindViewportBounds : undefined}
            className={cn(
              "weather-map-immersive",
              (data.layer === "warnings" || (frames.length > 0 && products.length > 1)) &&
                "weather-map-immersive--tall-controls",
            )}
            onObservationSelect={data.layer === "current" ? openMeteoStation : undefined}
            getObservationDetailsLabel={data.layer === "current" ? getObservationDetailsLabel : undefined}
            selectedWarningAreaId={data.layer === "warnings" ? selectedWarningAreaId : undefined}
            onWarningAreaSelect={data.layer === "warnings" ? selectWarningArea : undefined}
            getWarningAreaDetailsLabel={data.layer === "warnings" ? getWarningAreaDetailsLabel : undefined}
            temperaturePointLabels={
              data.layer === "temperature"
                ? {
                    loading: t("map.temperature.point.loading"),
                    error: t("map.temperature.point.error"),
                  }
                : undefined
            }
            radarPointLabels={
              data.layer === "radar"
                ? {
                    loading: t("map.radar.point.loading"),
                    unavailable: t("map.radar.point.unavailable"),
                    product: t(productDefinition.titleKey),
                  }
                : undefined
            }
            windPointLabels={data.layer === "wind" ? { unavailable: t("map.wind.point.unavailable") } : undefined}
          />
        )}

        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={showLayerPicker}
          aria-label={`${t("map.layer")}: ${t(layerDefinition.titleKey)}`}
          onClick={() => setShowLayerPicker(true)}
          className="absolute left-3 top-3 z-[500] flex h-11 max-w-[calc(100%-10.75rem)] items-center gap-2 rounded-control border border-foreground/15 bg-foreground/90 px-3 text-sm font-semibold text-background shadow-card backdrop-blur-sm transition hover:bg-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:hidden"
        >
          <Layers3 className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t(layerDefinition.titleKey)}</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </button>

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

        {data?.layer === "wind" && !activeWindField && windFieldQuery.isPending && (
          <div className="pointer-events-none absolute inset-0 z-[490] grid place-items-center">
            <div className="flex items-center gap-2 rounded-control border border-border/70 bg-surface/95 px-3 py-2 text-sm font-medium shadow-soft backdrop-blur-sm">
              <RotateCcw className="size-4 animate-spin text-accent" aria-hidden="true" />
              {t("map.wind.field.loading")}
            </div>
          </div>
        )}

        {data?.layer === "wind" && !activeWindField && windFieldQuery.isError && (
          <div className="absolute inset-0 z-[490] grid place-items-center bg-surface/55 p-6 text-center backdrop-blur-[2px]">
            <div className="rounded-card border border-border/70 bg-surface/95 p-4 shadow-card">
              <p className="font-semibold">{t("map.wind.field.error")}</p>
              <Button type="button" variant="glass" className="mt-3" onClick={() => windFieldQuery.refetch()}>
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
              onClick={() => {
                setShowOpacityControl((visible) => !visible);
                setShowMapInfo(false);
              }}
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="icon"
              className="size-10 bg-surface/95 md:hidden"
              aria-label={showMapInfo ? t("map.info.hide") : t("map.info.show")}
              aria-expanded={showMapInfo}
              aria-controls="map-mobile-information"
              onClick={() => {
                setShowMapInfo((visible) => !visible);
                setShowOpacityControl(false);
              }}
            >
              <Info className="size-4" aria-hidden="true" />
            </Button>
            {(data.legendUrl || data.layer === "wind" || data.layer === "warnings") && (
              <Button
                type="button"
                variant="icon"
                className="hidden size-10 bg-surface/95 md:inline-flex"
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
            {data.layer === "wind" && (
              <div className="mt-3 border-t border-border/70 pt-3">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-control px-2 py-1.5 text-left text-xs font-medium transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  aria-pressed={windAnimationEnabled}
                  onClick={() => setWindAnimationEnabled((enabled) => !enabled)}
                >
                  <span className="flex items-center gap-2">
                    <Wind className="size-4 text-accent" aria-hidden="true" />
                    {t("map.wind.particles")}
                  </span>
                  <span className="text-muted">
                    {t(windAnimationEnabled ? "map.wind.particles.on" : "map.wind.particles.off")}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {data && showMapInfo && (
          <div
            id="map-mobile-information"
            className="weather-scrollbar absolute left-3 right-3 top-16 z-[550] max-h-[55%] overflow-y-auto rounded-card border border-border/70 bg-surface/95 p-4 text-sm shadow-card backdrop-blur-sm md:hidden"
          >
            <p className="font-semibold text-foreground">{t(productDefinition.titleKey)}</p>
            <p className="mt-1 leading-5 text-muted">{t(productDefinition.descriptionKey)}</p>

            {coverageMessage && (
              <div className="mt-3 flex items-start gap-2 border-t border-border/70 pt-3 text-warning">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p>{coverageMessage}</p>
              </div>
            )}

            {layer === "warnings" && isUnverified && warningData && (
              <p className="mt-3 border-t border-border/70 pt-3 text-warning">
                {t("map.warnings.offline.description")}
              </p>
            )}

            {(data.legendUrl || data.layer === "wind") && (
              <div className="mt-3 border-t border-border/70 pt-3">
                <p className="text-xs font-semibold text-muted">{t("map.legend.title")}</p>
                <div
                  role="img"
                  aria-label={
                    data.unit
                      ? t("map.legend.label", {
                          product: t(productDefinition.titleKey),
                          unit:
                            data.layer === "temperature" && temperatureUnit === "f"
                              ? "°F"
                              : data.layer === "wind"
                                ? getWindSpeedUnitLabel(windSpeedUnit)
                                : data.unit,
                        })
                      : t("map.legend.labelNoUnit", { product: t(productDefinition.titleKey) })
                  }
                  className="mt-2"
                >
                  {data.layer === "temperature" ? (
                    <TemperatureLegend
                      legendUrl={data.legendUrl}
                      language={language}
                      temperatureUnit={temperatureUnit}
                    />
                  ) : data.layer === "wind" ? (
                    <WindLegend language={language} windSpeedUnit={windSpeedUnit} />
                  ) : (
                    <div
                      className={cn(
                        "bg-contain bg-left bg-no-repeat",
                        data.layer === "radar" ? "h-40 w-7" : "h-24 w-full bg-white",
                      )}
                      style={{ backgroundImage: `url(${data.legendUrl})` }}
                    />
                  )}
                </div>
              </div>
            )}

            {data.layer === "warnings" && (
              <div className="mt-3 border-t border-border/70 pt-3">
                <p className="font-semibold">{t("map.warnings.legend.title")}</p>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted">
                  {([1, 2, 3] as const).map((level) => (
                    <span key={level} className="flex items-center gap-2">
                      <span
                        className="size-3 rounded-sm"
                        style={{ backgroundColor: `hsl(var(--warning-level-${level}))` }}
                        aria-hidden="true"
                      />
                      {t("warnings.level", { level })}
                    </span>
                  ))}
                  <span className="flex items-center gap-2">
                    <span
                      className="size-3 rounded-sm"
                      style={{ backgroundColor: "hsl(var(--warning-drought))" }}
                      aria-hidden="true"
                    />
                    {t("warnings.drought")}
                  </span>
                  <span className="col-span-2 flex items-center gap-2">
                    <span className="h-3 w-5 rounded-sm border border-dashed border-muted" aria-hidden="true" />
                    {t("map.warnings.legend.upcoming")}
                  </span>
                </div>
              </div>
            )}

            <p className="mt-3 border-t border-border/70 pt-3 text-xs text-muted">
              {t("map.source")}:{" "}
              <a
                href={data.source.url}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-foreground underline decoration-border underline-offset-4"
              >
                {data.source.name}
              </a>
            </p>
          </div>
        )}

        {(data?.legendUrl || data?.layer === "wind") && showLegend && (
          <div className="absolute bottom-24 right-3 z-[500] hidden rounded-card border border-border/70 bg-surface/95 p-2 shadow-soft md:block">
            <div
              role="img"
              aria-label={
                data.unit
                  ? t("map.legend.label", {
                      product: t(productDefinition.titleKey),
                      unit:
                        data.layer === "temperature" && temperatureUnit === "f"
                          ? "°F"
                          : data.layer === "wind"
                            ? getWindSpeedUnitLabel(windSpeedUnit)
                            : data.unit,
                    })
                  : t("map.legend.labelNoUnit", { product: t(productDefinition.titleKey) })
              }
            >
              {data.layer === "temperature" ? (
                <TemperatureLegend legendUrl={data.legendUrl} language={language} temperatureUnit={temperatureUnit} />
              ) : data.layer === "wind" ? (
                <WindLegend language={language} windSpeedUnit={windSpeedUnit} />
              ) : (
                <div
                  className={cn(
                    "bg-contain bg-center bg-no-repeat",
                    data.layer === "radar" ? "h-40 w-7 sm:h-64 sm:w-10" : "h-24 w-48 bg-white p-2 sm:h-32 sm:w-64",
                  )}
                  style={{ backgroundImage: `url(${data.legendUrl})` }}
                />
              )}
            </div>
          </div>
        )}

        {data?.layer === "warnings" && showLegend && (
          <div className="absolute left-3 top-3 z-[500] hidden rounded-card border border-border/70 bg-surface/95 p-3 text-xs shadow-card backdrop-blur-sm md:block">
            <p className="font-semibold">{t("map.warnings.legend.title")}</p>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-muted">
              {([1, 2, 3] as const).map((level) => (
                <span key={level} className="flex items-center gap-2">
                  <span
                    className="size-3 rounded-sm"
                    style={{ backgroundColor: `hsl(var(--warning-level-${level}))` }}
                    aria-hidden="true"
                  />
                  {t("warnings.level", { level })}
                </span>
              ))}
              <span className="flex items-center gap-2">
                <span
                  className="size-3 rounded-sm"
                  style={{ backgroundColor: "hsl(var(--warning-drought))" }}
                  aria-hidden="true"
                />
                {t("warnings.drought")}
              </span>
              <span className="col-span-2 flex items-center gap-2">
                <span className="h-3 w-5 rounded-sm border border-dashed border-muted" aria-hidden="true" />
                {t("map.warnings.legend.upcoming")}
              </span>
            </div>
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
          <div className="absolute bottom-20 left-3 z-[500] rounded-control border border-border/70 bg-surface/95 px-3 py-2 text-xs font-medium shadow-soft backdrop-blur-sm md:bottom-3">
            {t("map.current.latest", { date: latestMeasurementTime })}
          </div>
        )}

        {data?.layer === "warnings" && (
          <div className="absolute inset-x-3 bottom-3 z-[500] space-y-2">
            <div
              className="map-overlay-scroll flex gap-2 overflow-x-auto pb-1"
              role="radiogroup"
              aria-label={t("map.warnings.filter")}
            >
              {WARNING_MAP_FILTERS[warningProduct].map((filter) => {
                const active = warningFilter === filter;
                const disabled = filter === "province" && !selectedProvince;
                return (
                  <button
                    key={filter}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    title={disabled ? t("map.warnings.filters.provinceUnavailable") : undefined}
                    onClick={() => selectWarningFilter(filter)}
                    className={cn(
                      "flex shrink-0 items-center gap-2 rounded-control border px-3 py-2 text-sm font-medium shadow-soft backdrop-blur-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-45",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border/70 bg-surface/95 text-muted hover:text-foreground",
                    )}
                  >
                    <span>{t(WARNING_FILTER_LABELS[filter])}</span>
                    <span className={cn("tabular-nums", active ? "text-background/70" : "text-muted")}>
                      {warningFilterCounts.get(filter) ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
            <div
              className="mx-auto grid w-full max-w-sm grid-cols-2 rounded-control border border-border/70 bg-surface/95 p-1 shadow-card backdrop-blur-sm"
              role="radiogroup"
              aria-label={t("map.product")}
            >
              {WARNING_MAP_PRODUCTS.map((candidate) => {
                const active = warningProduct === candidate.id;
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => selectProduct(candidate.id)}
                    className={cn(
                      "rounded-control px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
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

        {data && data.layer !== "warnings" && (frames.length > 0 || products.length > 1) && (
          <div className="absolute inset-x-3 bottom-3 z-[500] space-y-2">
            {frames.length > 0 && (
              <div className="rounded-card border border-border/70 bg-surface/95 p-3 shadow-card backdrop-blur-sm md:p-4">
                <div className="flex items-center gap-2 md:gap-3">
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
                    className="hidden size-9 shrink-0 md:inline-flex"
                    disabled={selectedFrameIndex <= 0}
                    aria-label={t("map.timeline.previous")}
                    onClick={() => selectFrame(selectedFrameIndex - 1)}
                  >
                    <SkipBack className="size-4" aria-hidden="true" />
                  </Button>
                  <div className="relative min-w-0 flex-1 pt-4">
                    {nowPosition !== null && (
                      <div
                        className="pointer-events-none absolute top-0 z-10"
                        style={{ left: `calc(0.5rem + (100% - 1rem) * ${nowPosition / 100})` }}
                      >
                        <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-[0.6rem] font-semibold leading-none text-foreground">
                          {t("map.timeline.now")}
                        </span>
                        <span
                          className="absolute left-1/2 top-3 h-3 w-px -translate-x-1/2 bg-foreground/70"
                          aria-hidden="true"
                        />
                      </div>
                    )}
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, frames.length - 1)}
                      value={selectedFrameIndex}
                      onChange={(event) => {
                        setIsPlaying(false);
                        selectFrame(Number(event.target.value));
                      }}
                      className="block w-full accent-accent"
                      aria-label={t("map.timeline.label")}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="icon"
                    className="hidden size-9 shrink-0 md:inline-flex"
                    disabled={selectedFrameIndex >= frames.length - 1}
                    aria-label={t("map.timeline.next")}
                    onClick={() => selectFrame(selectedFrameIndex + 1)}
                  >
                    <SkipForward className="size-4" aria-hidden="true" />
                  </Button>
                  <div className="w-[5.5rem] shrink-0 text-right md:w-28">
                    <p className="text-xs font-semibold md:text-sm">{frameTime ?? t("map.noTime")}</p>
                    <p className="mt-0.5 text-[0.65rem] text-muted">
                      {data.layer === "temperature"
                        ? `${data.modelName} · ${temperatureUnit === "f" ? "°F" : "°C"}`
                        : data.layer === "wind"
                          ? `${data.modelName} · ${getWindSpeedUnitLabel(windSpeedUnit)}`
                          : (data.unit ??
                            (data.layer === "satellite"
                              ? t("map.satellite.sourceShort")
                              : t("map.lightning.sourceShort")))}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {products.length > 1 && (
              <MapProductSelector
                products={products}
                activeProduct={product}
                variant="overlay"
                className="mx-auto max-w-sm md:hidden"
                label={t(layer === "temperature" || layer === "wind" ? "map.model" : "map.product")}
                onSelect={selectProduct}
              />
            )}
          </div>
        )}
      </div>

      <WarningDetailsSheet
        area={selectedWarningArea as WarningMapFeature | null}
        warnings={selectedAreaWarnings}
        referenceTime={selectedWarningReferenceTime}
        onClose={closeWarningDetails}
      />

      <MapLayerSheet open={showLayerPicker} activeLayer={layer} onSelect={selectLayer} onClose={closeLayerPicker} />

      <div className="hidden flex-col gap-2 text-sm leading-6 text-muted md:flex md:flex-row md:items-start md:justify-between">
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
