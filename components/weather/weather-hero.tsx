"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Droplets, Gauge, Heart, MapPin, Navigation, Umbrella, Wind } from "lucide-react";
import {
  calculateFeelsLike,
  formatDateTime,
  formatTime,
  formatDistance,
  formatHumidity,
  formatPressure,
  formatRainfall,
  formatTemperature,
  formatWind,
  getWeatherDescription,
  getWeatherMoodFromData,
} from "@/lib/weather-utils";
import type { SynopStation } from "@/types/imgw";
import type { ImgwCurrentWeather } from "@/types/imgw-current";
import type { WeatherRegion } from "@/types/weather-region";
import type { SelectedLocation } from "@/types/location";
import { WeatherIcon } from "@/components/weather/weather-icon";
import { WeatherEffects } from "@/components/weather/weather-effects";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useWeatherStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { isFavoriteLocation } from "@/lib/favorite-locations";

type DevWeatherEffectOverride = "rain" | "thunderstorm" | "none";

function readDevWeatherEffectOverride(): DevWeatherEffectOverride | null {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return null;
  const effect = new URLSearchParams(window.location.search).get("effect");
  if (effect === "rain" || effect === "thunderstorm" || effect === "none") return effect;
  if (effect === "storm") return "thunderstorm";
  return null;
}

export function WeatherHero({
  station,
  currentWeather,
  fetchedAt,
  currentWeatherLoading = false,
  region = "PL",
  currentForecastWeatherCode,
  locationName,
  distanceKm,
  showFavoriteButton = false,
  favoriteLocation,
  nearbyPrecipitation,
}: {
  station: SynopStation;
  currentWeather?: ImgwCurrentWeather | null;
  fetchedAt?: string | null;
  currentWeatherLoading?: boolean;
  region?: WeatherRegion;
  currentForecastWeatherCode?: number | null;
  locationName?: string;
  distanceKm?: number | null;
  showFavoriteButton?: boolean;
  favoriteLocation?: SelectedLocation | null;
  nearbyPrecipitation?: ReactNode;
}) {
  const { language, t } = useI18n();
  const temperatureUnit = useWeatherStore((state) => state.temperatureUnit);
  const windSpeedUnit = useWeatherStore((state) => state.windSpeedUnit);
  const precipitationUnit = useWeatherStore((state) => state.precipitationUnit);
  const pressureUnit = useWeatherStore((state) => state.pressureUnit);
  const distanceUnit = useWeatherStore((state) => state.distanceUnit);
  const favorites = useWeatherStore((state) => state.favorites);
  const favoriteLocations = useWeatherStore((state) => state.favoriteLocations);
  const toggleFavorite = useWeatherStore((state) => state.toggleFavorite);
  const toggleFavoriteLocation = useWeatherStore((state) => state.toggleFavoriteLocation);
  const [devEffectOverride, setDevEffectOverride] = useState<DevWeatherEffectOverride | null>(null);
  const favorite = favoriteLocation
    ? isFavoriteLocation(favoriteLocations, favoriteLocation)
    : favorites.includes(station.id);
  const favoriteName = favoriteLocation?.name ?? station.name;
  const displayedLocationName = locationName ?? station.name;
  const lastUpdatedAt = fetchedAt ?? currentWeather?.fetchedAt ?? null;
  const hasGlobalModel = region === "GLOBAL" || currentWeather?.coverage === "global-model";
  const hasFullHybridAnalysis = currentWeather?.coverage === "full" || currentWeather?.coverage === "hourly";
  const hasPartialHybridAnalysis = currentWeather?.coverage === "precipitation-only";
  const hasDistantFallback =
    !hasGlobalModel &&
    !hasFullHybridAnalysis &&
    !currentWeatherLoading &&
    distanceKm !== undefined &&
    distanceKm !== null &&
    distanceKm >= 30;
  const formattedDistance = formatDistance(distanceKm ?? null, language, distanceUnit);
  const displayedStation = currentWeather
    ? {
        ...station,
        measuredAt: hasFullHybridAnalysis || hasGlobalModel ? currentWeather.measuredAt : station.measuredAt,
        temperature: currentWeather.temperature ?? station.temperature,
        windSpeed: currentWeather.windSpeed ?? station.windSpeed,
        windDirection: currentWeather.windDirection ?? station.windDirection,
        humidity: currentWeather.humidity ?? station.humidity,
        pressure: currentWeather.pressure ?? station.pressure,
        rainfall: currentWeather.precipitation10m ?? station.rainfall,
      }
    : station;
  const mood = getWeatherMoodFromData(displayedStation);
  const feelsLike =
    currentWeather?.feelsLike ??
    calculateFeelsLike(displayedStation.temperature, displayedStation.humidity, displayedStation.windSpeed);
  const metrics = [
    { icon: Droplets, label: t("weather.humidity"), value: formatHumidity(displayedStation.humidity, language) },
    {
      icon: Wind,
      label: t("weather.wind"),
      value: formatWind(displayedStation.windSpeed, null, language, windSpeedUnit),
    },
    {
      icon: Umbrella,
      label: hasGlobalModel
        ? t("weather.currentPrecipitation")
        : currentWeather?.precipitation10m !== null && currentWeather?.precipitation10m !== undefined
          ? t("weather.rainfall10m")
          : t("weather.rainfallTotal"),
      value: formatRainfall(displayedStation.rainfall, language, precipitationUnit),
    },
    {
      icon: Gauge,
      label: t("weather.pressure"),
      value: formatPressure(displayedStation.pressure, language, pressureUnit),
    },
  ];
  const effectPrecipitation10m =
    devEffectOverride === "rain" || devEffectOverride === "thunderstorm"
      ? 0.1
      : devEffectOverride === "none"
        ? 0
        : currentWeather?.precipitation10m;
  const effectThunderstorm =
    devEffectOverride === "thunderstorm"
      ? true
      : devEffectOverride === "rain" || devEffectOverride === "none"
        ? false
        : currentWeather?.condition === "thunderstorm";
  const weatherDescription =
    hasGlobalModel && !currentWeather
      ? t(currentWeatherLoading ? "common.loading" : "common.noData")
      : getWeatherDescription(
          displayedStation,
          language,
          currentWeather?.condition,
          currentWeather?.weatherCode,
          currentWeather?.cloudCover,
          currentForecastWeatherCode,
        );

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const updateOverride = () => setDevEffectOverride(readDevWeatherEffectOverride());
    updateOverride();
    window.addEventListener("popstate", updateOverride);
    return () => window.removeEventListener("popstate", updateOverride);
  }, []);

  return (
    <motion.section
      id="current-weather"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: "easeOut" }}
      className="relative isolate scroll-mt-24 overflow-hidden rounded-panel border border-border/70 bg-surface-raised px-5 py-6 shadow-card sm:px-8 sm:py-8 lg:px-10"
    >
      <WeatherEffects precipitation10m={effectPrecipitation10m} thunderstorm={effectThunderstorm} />
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-sm font-medium text-muted">
                <MapPin className="size-4" />
                {displayedLocationName}
              </span>
            </div>
            <div className="mt-2 space-y-1 text-xs text-muted">
              <p>
                {hasGlobalModel
                  ? t("location.heroGlobalModelSource", { location: displayedLocationName })
                  : currentWeatherLoading
                    ? t("location.heroHybridLoading", { station: station.name })
                    : hasFullHybridAnalysis
                      ? t("location.heroHybridSource", { location: displayedLocationName })
                      : hasPartialHybridAnalysis
                        ? t("location.heroHybridPartial", { station: station.name, distance: formattedDistance })
                        : locationName
                          ? t("location.heroStationFallbackWithDistance", {
                              station: station.name,
                              distance: formattedDistance,
                            })
                          : t("location.heroStationFallback", { station: station.name })}
              </p>
              {hasFullHybridAnalysis && locationName && (
                <p>{t("location.heroNearestStation", { station: station.name, distance: formattedDistance })}</p>
              )}
              {hasDistantFallback && (
                <p className="flex items-start gap-1.5 text-warning">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  {t("location.heroDistantFallback")}
                </p>
              )}
            </div>
          </div>
          {showFavoriteButton && (
            <Button
              type="button"
              variant="ghost"
              className="size-10 shrink-0 p-0"
              aria-label={
                favorite
                  ? t("favorites.removeLocation", { name: favoriteName })
                  : t("favorites.addLocation", { name: favoriteName })
              }
              title={favorite ? t("favorites.remove") : t("favorites.add")}
              onClick={() => (favoriteLocation ? toggleFavoriteLocation(favoriteLocation) : toggleFavorite(station.id))}
            >
              <Heart className={cn("size-5", favorite && "fill-rose-500 text-rose-500")} />
            </Button>
          )}
        </div>
        <div className="mt-8 flex items-end justify-between gap-3 sm:mt-10">
          <div>
            <div className="text-[5.8rem] font-semibold leading-[0.85] tracking-[-0.1em] sm:text-[8rem]">
              {formatTemperature(displayedStation.temperature, language, temperatureUnit)}
            </div>
            <p className="mt-5 text-xl font-medium tracking-tight sm:text-2xl">{weatherDescription}</p>
            <p className="mt-1 text-sm text-muted">
              {t("weather.feelsLike")} {formatTemperature(feelsLike, language, temperatureUnit)} ·{" "}
              {hasGlobalModel ? t("weather.modelUpdate") : t("weather.measurement")}{" "}
              {formatDateTime(displayedStation.measuredAt, language)}
            </p>
            {lastUpdatedAt && (
              <p className="mt-1 text-xs text-muted">
                {t("weather.lastUpdated", { time: formatTime(lastUpdatedAt, language) })}
              </p>
            )}
          </div>
          {(!hasGlobalModel || currentWeather) && (
            <WeatherIcon
              mood={mood}
              condition={currentWeather?.condition}
              className="mb-4 size-20 text-accent sm:size-28"
            />
          )}
        </div>
        {nearbyPrecipitation}
        <div className="mt-8 grid grid-cols-2 gap-2.5 sm:mt-10 lg:grid-cols-4">
          {metrics.map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-card border border-border/60 bg-surface-muted p-3.5">
              <div className="flex items-center gap-2 text-xs text-muted">
                <Icon className="size-3.5 text-accent" />
                {label}
              </div>
              <p className="mt-2 text-base font-semibold">{value}</p>
            </div>
          ))}
        </div>
        {displayedStation.windDirection !== null && (
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
            <Navigation className="size-3.5" style={{ transform: `rotate(${displayedStation.windDirection}deg)` }} />
            {t("weather.windDirection")}: {displayedStation.windDirection}°
          </p>
        )}
      </div>
    </motion.section>
  );
}
