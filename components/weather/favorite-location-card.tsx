"use client";

import { motion } from "framer-motion";
import { Droplets, Gauge, Heart, Wind } from "lucide-react";
import { useCurrentWeather } from "@/hooks/use-current-weather";
import { useI18n } from "@/lib/i18n";
import { useWeatherStore } from "@/lib/store";
import {
  formatHumidity,
  formatPressure,
  formatTemperature,
  formatWind,
  getWeatherMoodFromData,
} from "@/lib/weather-utils";
import type { SynopStation } from "@/types/imgw";
import type { SelectedLocation } from "@/types/location";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { WeatherIcon } from "@/components/weather/weather-icon";

export function FavoriteLocationCard({
  location,
  stations,
  index = 0,
}: {
  location: SelectedLocation;
  stations: SynopStation[];
  index?: number;
}) {
  const { language, t } = useI18n();
  const selectLocation = useWeatherStore((state) => state.selectLocation);
  const toggleFavoriteLocation = useWeatherStore((state) => state.toggleFavoriteLocation);
  const temperatureUnit = useWeatherStore((state) => state.temperatureUnit);
  const windSpeedUnit = useWeatherStore((state) => state.windSpeedUnit);
  const pressureUnit = useWeatherStore((state) => state.pressureUnit);
  const { data: currentWeather } = useCurrentWeather(location.latitude, location.longitude, location.region);
  const fallbackStation = stations.find((station) => station.id === location.stationId);
  const weather: SynopStation = {
    id: location.stationId ?? `location:${location.latitude},${location.longitude}`,
    name: location.name,
    measuredAt: currentWeather?.measuredAt ?? fallbackStation?.measuredAt ?? null,
    temperature: currentWeather?.temperature ?? fallbackStation?.temperature ?? null,
    windSpeed: currentWeather?.windSpeed ?? fallbackStation?.windSpeed ?? null,
    windDirection: currentWeather?.windDirection ?? fallbackStation?.windDirection ?? null,
    humidity: currentWeather?.humidity ?? fallbackStation?.humidity ?? null,
    rainfall: currentWeather?.precipitation10m ?? fallbackStation?.rainfall ?? null,
    pressure: currentWeather?.pressure ?? fallbackStation?.pressure ?? null,
  };
  const details = [location.admin2, location.admin1, location.country]
    .filter((value, position, values): value is string => Boolean(value) && values.indexOf(value) === position)
    .join(" · ");

  function selectFavoriteLocation() {
    selectLocation(location);
    window.requestAnimationFrame(() => {
      document.getElementById("current-weather")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.025, 0.3), duration: 0.3 }}
    >
      <Card className="group relative h-full overflow-hidden p-4 transition duration-300 hover:-translate-y-1 hover:bg-surface-raised/90">
        <button
          type="button"
          onClick={selectFavoriteLocation}
          className="w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <div className="flex items-start justify-between gap-12">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{location.name}</p>
              {details && <p className="mt-0.5 truncate text-[0.68rem] text-muted">{details}</p>}
              <p className="mt-3 text-4xl font-light tracking-[-0.08em]">
                {formatTemperature(weather.temperature, language, temperatureUnit)}
              </p>
            </div>
            <WeatherIcon
              mood={getWeatherMoodFromData(weather)}
              condition={currentWeather?.condition}
              className="size-9 shrink-0 text-accent"
            />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-[0.68rem] text-muted">
            <span className="flex items-center gap-1">
              <Droplets className="size-3" />
              {formatHumidity(weather.humidity, language)}
            </span>
            <span className="flex items-center gap-1">
              <Wind className="size-3" />
              {formatWind(weather.windSpeed, null, language, windSpeedUnit)}
            </span>
            <span className="flex items-center gap-1">
              <Gauge className="size-3" />
              {formatPressure(weather.pressure, language, pressureUnit)}
            </span>
          </div>
        </button>
        <Button
          type="button"
          variant="ghost"
          className="absolute right-3 top-12 size-8 p-0"
          aria-label={t("favorites.removeLocation", { name: location.name })}
          title={t("favorites.remove")}
          onClick={() => toggleFavoriteLocation(location)}
        >
          <Heart className="size-4 fill-rose-500 text-rose-500" />
        </Button>
      </Card>
    </motion.div>
  );
}
