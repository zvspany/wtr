"use client";

import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import { CalendarDays, ChevronRight, Clock3, CloudRain, CloudSun, Droplets, ExternalLink, RefreshCw, ThermometerSun, Wind, type LucideIcon } from "lucide-react";
import { DayForecastCharts } from "@/components/charts/day-forecast-charts";
import { DayForecastModal } from "@/components/forecast/day-forecast-modal";
import { ForecastIcon } from "@/components/forecast/forecast-icon";
import { LoadingSkeleton } from "@/components/states/loading-skeleton";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useForecast } from "@/hooks/use-forecast";
import { useI18n } from "@/lib/i18n";
import {
  formatForecastRainfall,
  formatForecastTemperature,
  formatForecastWind,
  getForecastCondition,
  getHourlyForecastForDay,
  getUpcomingHourlyForecast,
} from "@/lib/forecast-utils";
import type { DailyForecast, HourlyForecast } from "@/types/forecast";

function formatHour(value: string) {
  return value.slice(11, 16);
}

function formatDay(value: string, locale: string, todayLabel: string, index: number) {
  if (index === 0) return todayLabel;
  return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`));
}

function getMaximum(values: Array<number | null>) {
  const availableValues = values.filter((value): value is number => value !== null);
  return availableValues.length ? Math.max(...availableValues) : null;
}

function getMinimum(values: Array<number | null>) {
  const availableValues = values.filter((value): value is number => value !== null);
  return availableValues.length ? Math.min(...availableValues) : null;
}

function getTotal(values: Array<number | null>) {
  const availableValues = values.filter((value): value is number => value !== null);
  return availableValues.length ? availableValues.reduce((total, value) => total + value, 0) : null;
}

function HourlySummaryMetric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/30 bg-white/20 p-3 dark:border-white/10 dark:bg-white/5">
      <Icon className="size-4 text-sky-700 dark:text-sky-300" />
      <p className="mt-2 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}

function HourlyForecastSummary({ hours }: { hours: HourlyForecast[] }) {
  const { language, t } = useI18n();
  const minimumTemperature = getMinimum(hours.map((hour) => hour.temperature));
  const maximumTemperature = getMaximum(hours.map((hour) => hour.temperature));
  const maximumWind = getMaximum(hours.map((hour) => hour.windSpeed));
  const rainfallTotal = getTotal(hours.map((hour) => hour.precipitation));
  const maximumRainfallProbability = getMaximum(hours.map((hour) => hour.precipitationProbability));
  const temperatureRange = minimumTemperature === null || maximumTemperature === null
    ? "—"
    : `${formatForecastTemperature(minimumTemperature, language)} / ${formatForecastTemperature(maximumTemperature, language)}`;

  return (
    <div className="mt-auto hidden border-t border-white/30 pt-4 dark:border-white/10 lg:block">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t("forecast.nextHoursOverview")}</p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <HourlySummaryMetric icon={ThermometerSun} label={t("forecast.temperatureRange")} value={temperatureRange} />
        <HourlySummaryMetric icon={Wind} label={t("forecast.maxWind")} value={formatForecastWind(maximumWind, language)} />
        <HourlySummaryMetric icon={CloudRain} label={t("forecast.rainfallTotal")} value={formatForecastRainfall(rainfallTotal, language)} />
        <HourlySummaryMetric icon={Droplets} label={t("forecast.maxProbability")} value={maximumRainfallProbability === null ? "—" : `${maximumRainfallProbability}%`} />
      </div>
    </div>
  );
}

function DailyForecastRow({ day, index, onSelect }: { day: DailyForecast; index: number; onSelect: (day: DailyForecast) => void }) {
  const { language, locale, t } = useI18n();
  const label = formatDay(day.date, locale, t("forecast.today"), index);
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.28 }}
      className="border-t border-white/30 first:border-t-0 dark:border-white/10"
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.99 }}
        aria-label={t("forecast.openDayDetails", { day: label })}
        className="grid w-full grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl px-1 py-3 text-left transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 dark:hover:bg-white/5 sm:grid-cols-[5rem_minmax(0,1fr)_5rem_auto_1rem]"
        onClick={() => onSelect(day)}
      >
        <p className="text-sm font-semibold capitalize">{label}</p>
        <div className="flex min-w-0 items-center gap-2">
          <ForecastIcon code={day.weatherCode} className="size-6 shrink-0 text-sky-600 dark:text-sky-300" />
          <span className="truncate text-xs text-slate-600 dark:text-slate-300">{getForecastCondition(day.weatherCode, language)} · {formatForecastRainfall(day.precipitation, language)}</span>
        </div>
        <span className="hidden items-center gap-1 text-xs text-sky-700 dark:text-sky-300 sm:flex"><Droplets className="size-3" />{day.precipitationProbability === null ? "—" : `${day.precipitationProbability}%`}</span>
        <p className="whitespace-nowrap text-sm"><strong>{formatForecastTemperature(day.temperatureMax, language)}</strong><span className="ml-2 text-slate-500 dark:text-slate-400">{formatForecastTemperature(day.temperatureMin, language)}</span></p>
        <ChevronRight className="hidden size-4 text-slate-400 sm:block" />
      </motion.button>
    </motion.li>
  );
}

export function ForecastPanel({ latitude, longitude, locationName }: { latitude?: number; longitude?: number; locationName: string }) {
  const { language, t } = useI18n();
  const { data: forecast, isPending, isError, refetch } = useForecast(latitude, longitude);
  const [selectedDay, setSelectedDay] = useState<DailyForecast | null>(null);
  const closeDayDetails = useCallback(() => setSelectedDay(null), []);
  const upcomingHours = forecast ? getUpcomingHourlyForecast(forecast.hourly) : [];
  const todayHours = forecast?.daily[0] ? getHourlyForecastForDay(forecast.hourly, forecast.daily[0].date) : [];
  const selectedDayHours = forecast && selectedDay ? getHourlyForecastForDay(forecast.hourly, selectedDay.date) : [];

  return (
    <section className="space-y-3">
      <div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-sky-700 dark:text-sky-300"><CloudSun className="size-4" />{t("forecast.label")}</p>
        <h2 className="mt-2 text-xl font-semibold tracking-tight">{t("forecast.title")}</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">{t("forecast.description", { location: locationName })}</p>
      </div>

      {!Number.isFinite(latitude) || !Number.isFinite(longitude) || isPending ? (
        <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr]" aria-busy="true">
          <LoadingSkeleton className="h-60" />
          <LoadingSkeleton className="h-60" />
        </div>
      ) : isError || !forecast ? (
        <Card className="flex min-h-40 flex-col items-center justify-center p-6 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t("forecast.error")}</p>
          <Button variant="glass" className="mt-4" onClick={() => refetch()}><RefreshCw className="size-4" />{t("common.retry")}</Button>
        </Card>
      ) : !forecast.hourly.length || !forecast.daily.length ? (
        <EmptyState title={t("forecast.emptyTitle")} description={t("forecast.emptyDescription")} />
      ) : (
        <div className="space-y-3">
          <div className="grid items-start gap-3 lg:grid-cols-[1.35fr_1fr] lg:items-stretch">
            <Card className="flex flex-col overflow-hidden p-4 sm:p-5 lg:h-full">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="size-4 text-sky-600 dark:text-sky-300" />{t("forecast.hourly")}</h3>
              <div className="weather-scrollbar -mx-4 mt-4 overflow-x-auto px-4 pb-2 sm:-mx-5 sm:px-5 lg:mt-5">
                <ul className="flex min-w-max gap-2">
                  {upcomingHours.map((hour, index) => (
                    <motion.li
                      key={hour.time}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(index * 0.018, 0.3), duration: 0.25 }}
                      className="w-[4.6rem] rounded-2xl border border-white/35 bg-white/25 px-2 py-3 text-center dark:border-white/10 dark:bg-white/5 lg:w-[5.5rem] lg:py-4"
                      title={getForecastCondition(hour.weatherCode, language)}
                    >
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{formatHour(hour.time)}</p>
                      <ForecastIcon code={hour.weatherCode} className="mx-auto my-3 size-6 text-sky-600 dark:text-sky-300" />
                      <p className="text-lg font-semibold tracking-tight">{formatForecastTemperature(hour.temperature, language)}</p>
                      <p className="mt-2 flex items-center justify-center gap-1 text-[0.66rem] text-sky-700 dark:text-sky-300"><Droplets className="size-3" />{hour.precipitationProbability === null ? "—" : `${hour.precipitationProbability}%`}</p>
                      <div className="mt-3 hidden space-y-1.5 border-t border-white/35 pt-3 text-[0.66rem] text-slate-600 dark:border-white/10 dark:text-slate-300 lg:block">
                        <p className="flex items-center justify-center gap-1" title={t("forecast.apparentTemperature")}>
                          <ThermometerSun className="size-3 text-sky-600 dark:text-sky-300" />
                          {formatForecastTemperature(hour.feelsLike, language)}
                        </p>
                        <p className="flex items-center justify-center gap-1" title={t("weather.wind")}>
                          <Wind className="size-3 text-sky-600 dark:text-sky-300" />
                          {formatForecastWind(hour.windSpeed, language)}
                        </p>
                        <p className="flex items-center justify-center gap-1" title={t("forecast.precipitation")}>
                          <CloudRain className="size-3 text-sky-600 dark:text-sky-300" />
                          {formatForecastRainfall(hour.precipitation, language)}
                        </p>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              </div>
              <HourlyForecastSummary hours={upcomingHours} />
            </Card>
            <Card className="p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="size-4 text-sky-600 dark:text-sky-300" />{t("forecast.daily")}</h3>
              <ul className="mt-2">{forecast.daily.map((day, index) => <DailyForecastRow day={day} index={index} key={day.date} onSelect={setSelectedDay} />)}</ul>
            </Card>
          </div>
          <DayForecastCharts hours={todayHours} />
        </div>
      )}

      <p className="text-[0.68rem] text-slate-500 dark:text-slate-400">
        {t("forecast.source")} <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline decoration-slate-400/60 underline-offset-2 transition hover:text-sky-700 dark:hover:text-sky-300">Open-Meteo <ExternalLink className="size-3" /></a>
      </p>

      <DayForecastModal day={selectedDay} hours={selectedDayHours} locationName={locationName} onClose={closeDayDetails} />
    </section>
  );
}
