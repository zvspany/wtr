"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CloudRain,
  Compass,
  Droplets,
  Gauge,
  MapPin,
  Navigation,
  Thermometer,
  Wind,
} from "lucide-react";
import { ErrorState } from "@/components/states/error-state";
import { PageLoadingSkeleton } from "@/components/states/loading-skeleton";
import { OfflineDataNotice } from "@/components/states/offline-data-notice";
import { Card } from "@/components/ui/card";
import { MetricCard } from "@/components/weather/metric-card";
import { useMeteoObservation } from "@/hooks/use-meteo-stations";
import { useI18n } from "@/lib/i18n";
import { useWeatherStore } from "@/lib/store";
import {
  formatDateTime,
  formatHumidity,
  formatRainfall,
  formatTemperature,
  formatWindSpeed,
  getWindDirection,
} from "@/lib/weather-utils";
import type { CurrentObservationProductId } from "@/types/weather-map";

const IMGW_METEO_SOURCE_URL = "https://danepubliczne.imgw.pl/api/data/meteo";
const OLDER_MEASUREMENT_THRESHOLD_MS = 2 * 60 * 60 * 1000;

export function MeteoStationDetailPage({ id, product }: { id: string; product: CurrentObservationProductId }) {
  const { data: snapshot, isPending, isError, refetch } = useMeteoObservation(id);
  const { language, locale, t } = useI18n();
  const temperatureUnit = useWeatherStore((state) => state.temperatureUnit);
  const windSpeedUnit = useWeatherStore((state) => state.windSpeedUnit);
  const precipitationUnit = useWeatherStore((state) => state.precipitationUnit);
  const backHref = `/map?layer=current&product=${product}`;

  if (isPending) return <PageLoadingSkeleton />;
  if (isError || !snapshot) return <ErrorState onRetry={() => refetch()} description={t("station.meteo.error")} />;
  const station = snapshot.data;

  if (!station) {
    return (
      <Card className="flex min-h-64 flex-col items-center justify-center p-8 text-center">
        <MapPin className="size-7 text-muted" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold">{t("station.meteo.notFound")}</h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-muted">{t("station.meteo.notFoundDescription")}</p>
        <Link
          href={backHref}
          className="surface-control mt-5 inline-flex items-center gap-2 rounded-control px-4 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("station.meteo.backToMap")}
        </Link>
      </Card>
    );
  }

  const latestMeasurementTimestamp = station.measuredAt ? Date.parse(station.measuredAt) : null;
  const measurementDetail = (measuredAt: string | null) => {
    if (!measuredAt) return t("station.meteo.measurementTimeUnavailable");
    const formattedDate = formatDateTime(measuredAt, language);
    const measurementTimestamp = Date.parse(measuredAt);
    const isOlderMeasurement =
      latestMeasurementTimestamp !== null &&
      Number.isFinite(measurementTimestamp) &&
      latestMeasurementTimestamp - measurementTimestamp > OLDER_MEASUREMENT_THRESHOLD_MS;
    return t(isOlderMeasurement ? "station.meteo.olderMeasurement" : "station.meteo.measuredAt", {
      date: formattedDate,
    });
  };
  const metrics = [
    station.humidity !== null
      ? {
          icon: Droplets,
          label: t("weather.humidity"),
          value: formatHumidity(station.humidity, language),
          detail: measurementDetail(station.humidityMeasuredAt),
        }
      : null,
    station.windSpeed !== null
      ? {
          icon: Wind,
          label: t("station.meteo.averageWind"),
          value: formatWindSpeed(station.windSpeed, language, windSpeedUnit),
          detail: measurementDetail(station.windMeasuredAt),
        }
      : null,
    station.maximumWindSpeed !== null
      ? {
          icon: Gauge,
          label: t("station.meteo.maximumWind"),
          value: formatWindSpeed(station.maximumWindSpeed, language, windSpeedUnit),
          detail: measurementDetail(station.maximumWindSpeedMeasuredAt),
        }
      : null,
    station.windGust10m !== null
      ? {
          icon: Navigation,
          label: t("station.meteo.windGust10m"),
          value: formatWindSpeed(station.windGust10m, language, windSpeedUnit),
          detail: measurementDetail(station.windGust10mMeasuredAt),
        }
      : null,
    station.windDirection !== null
      ? {
          icon: Compass,
          label: t("weather.windDirection"),
          value: `${Math.round(station.windDirection)}° ${getWindDirection(station.windDirection)}`,
          detail: measurementDetail(station.windDirectionMeasuredAt),
        }
      : null,
    station.precipitation10m !== null
      ? {
          icon: CloudRain,
          label: t("weather.rainfall10m"),
          value: formatRainfall(station.precipitation10m, language, precipitationUnit),
          detail: measurementDetail(station.precipitation10mMeasuredAt),
        }
      : null,
    station.groundTemperature !== null
      ? {
          icon: Thermometer,
          label: t("station.meteo.groundTemperature"),
          value: formatTemperature(station.groundTemperature, language, temperatureUnit),
          detail: measurementDetail(station.groundTemperatureMeasuredAt),
        }
      : null,
  ].filter((metric): metric is NonNullable<typeof metric> => metric !== null);
  const coordinateFormatter = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
  const coordinates = `${coordinateFormatter.format(station.latitude)}, ${coordinateFormatter.format(station.longitude)}`;

  return (
    <div className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 rounded-control px-1 py-1 text-sm font-medium text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("station.meteo.backToMap")}
      </Link>

      {snapshot.responseSource === "cache" && (
        <OfflineDataNotice
          title={t("station.meteo.offlineTitle")}
          description={t("station.meteo.offlineDescription")}
          fetchedAt={snapshot.fetchedAt}
        />
      )}

      <section className="rounded-panel border border-border/70 bg-surface-raised px-5 py-6 shadow-card sm:px-8 sm:py-8">
        <p className="section-kicker">{t("station.meteo.label")}</p>
        <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{station.name}</h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <MapPin className="size-4 shrink-0 text-accent" aria-hidden="true" />
              <span>{coordinates}</span>
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-5xl font-semibold leading-none tracking-tight sm:text-6xl">
              {formatTemperature(station.temperature, language, temperatureUnit)}
            </p>
            <p className="mt-2 text-xs text-muted">{measurementDetail(station.temperatureMeasuredAt)}</p>
          </div>
        </div>
      </section>

      <section>
        <p className="section-kicker">{t("station.meteo.measurementsLabel")}</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">{t("station.meteo.parameters")}</h2>
        <p className="mb-4 mt-1 max-w-2xl text-sm leading-6 text-muted">{t("station.meteo.parametersDescription")}</p>
        {metrics.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map((metric, index) => (
              <MetricCard {...metric} index={index} key={metric.label} />
            ))}
          </div>
        ) : (
          <p className="rounded-card border border-border/70 bg-surface p-4 text-sm text-muted">
            {t("station.meteo.noAdditionalMeasurements")}
          </p>
        )}
      </section>

      <section>
        <p className="section-kicker">{t("station.meteo.stationDetails")}</p>
        <dl className="mt-3 grid gap-x-8 gap-y-4 border-y border-border/70 py-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-muted">{t("station.meteo.stationId")}</dt>
            <dd className="mt-1 font-medium tabular-nums">{station.id}</dd>
          </div>
          <div>
            <dt className="text-muted">{t("station.meteo.coordinates")}</dt>
            <dd className="mt-1 font-medium tabular-nums">{coordinates}</dd>
          </div>
          {station.elevation !== null && (
            <div>
              <dt className="text-muted">{t("station.meteo.elevation")}</dt>
              <dd className="mt-1 font-medium">{t("station.meteo.elevationValue", { value: station.elevation })}</dd>
            </div>
          )}
          {station.establishedYear !== null && (
            <div>
              <dt className="text-muted">{t("station.meteo.establishedYear")}</dt>
              <dd className="mt-1 flex items-center gap-1.5 font-medium">
                <CalendarDays className="size-4 text-accent" aria-hidden="true" />
                {station.establishedYear}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-muted">{t("station.lastMeasurement")}</dt>
            <dd className="mt-1 font-medium">{formatDateTime(station.measuredAt, language)}</dd>
          </div>
          <div>
            <dt className="text-muted">{t("station.source")}</dt>
            <dd className="mt-1 font-medium">
              <a
                href={IMGW_METEO_SOURCE_URL}
                target="_blank"
                rel="noreferrer"
                className="text-accent underline-offset-4 hover:underline"
              >
                {t("station.publicApi")}
              </a>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
