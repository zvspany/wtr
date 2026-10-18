"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Cloud, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton } from "@/components/states/loading-skeleton";
import { useCloudObservation } from "@/hooks/use-cloud-observation";
import { CLOUD_TYPE_CODES, CLOUD_TYPE_NAMES } from "@/lib/cloud-types";
import { useI18n } from "@/lib/i18n";
import { useWeatherStore } from "@/lib/store";
import { CLOUD_BASE_RANGES, isCloudObservationFresh } from "@/lib/synop-clouds";
import { formatDistance } from "@/lib/weather-utils";
import type { CloudLayer } from "@/types/cloud-observation";

function CloudLayerRow({ layer, code }: { layer: CloudLayer; code: number | null }) {
  const { t } = useI18n();
  const present = code !== null && code > 0;
  const label = t(`clouds.layer.${layer}`);
  return (
    <details className="group rounded-card border border-border/60 bg-surface-muted/55 open:bg-surface-raised/70">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-card p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${present ? "bg-accent" : "bg-muted/40"}`}
          />
          {label}
        </span>
        <span className="flex items-center gap-2 text-right text-xs font-semibold sm:text-sm">
          {code === null ? "—" : code === 0 ? t("clouds.absent") : CLOUD_TYPE_CODES[layer][code]}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted transition group-open:rotate-180" />
        </span>
      </summary>
      <div className="mx-4 border-t border-border/60 py-3 text-sm leading-6">
        {present && (
          <>
            <h4 className="font-semibold">{t(`clouds.name.${layer}.${code}` as Parameters<typeof t>[0])}</h4>
            <p className="mb-2 italic text-muted">{CLOUD_TYPE_NAMES[layer][code]}</p>
          </>
        )}
        <p className="text-muted">
          {code === null
            ? t("clouds.unknownType")
            : code === 0
              ? t("clouds.absentDescription")
              : t(`clouds.${layer}.${code}` as Parameters<typeof t>[0])}
        </p>
      </div>
    </details>
  );
}

export function StationCloudCard({ latitude, longitude }: { latitude: number; longitude: number }) {
  const { language, locale, t } = useI18n();
  const distanceUnit = useWeatherStore((state) => state.distanceUnit);
  const { data, isPending, isError, refetch } = useCloudObservation(latitude, longitude);
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);
  const observation =
    data?.observation && isCloudObservationFresh(data.observation.measuredAt, clockNow) ? data.observation : null;
  const range = observation?.baseCode != null ? CLOUD_BASE_RANGES[observation.baseCode] : null;
  const clear = observation?.cloudCoverOctas === 0;
  const baseLabel = clear
    ? t("clouds.clear")
    : observation?.skyObscured
      ? t("clouds.obscured")
      : range
        ? range[1] === null
          ? `${range[0]}+ m`
          : `${range[0]}–${range[1]} m`
        : t("common.noData");
  const observedAt = observation
    ? new Intl.DateTimeFormat(locale, {
        timeZone: "Europe/Warsaw",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(observation.measuredAt))
    : "";

  return (
    <Card className="p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <Cloud aria-hidden="true" className="size-5 text-accent" />
        {t("clouds.title")}
      </h3>
      <p className="mt-1 text-xs text-muted">{t("clouds.observationLabel")}</p>
      {isPending ? (
        <div aria-busy="true" aria-label={t("clouds.loading")}>
          <LoadingSkeleton className="mt-4 h-48" />
        </div>
      ) : isError || !observation ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted" role={isError ? "alert" : undefined}>
            {t(isError ? "clouds.error" : "clouds.empty", { radius: formatDistance(150, language, distanceUnit) })}
          </p>
          <Button variant="glass" onClick={() => void refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted">
            {t("clouds.station", {
              station: observation.stationName,
              distance: formatDistance(observation.distanceKm, language, distanceUnit),
            })}
          </p>
          <p className="mt-1 text-xs text-muted">
            <time dateTime={observation.measuredAt}>{observedAt}</time> · {t("clouds.localTime")}
          </p>
          <div className="mt-4 rounded-card border border-border/60 bg-surface-muted/55 p-4">
            <p className="text-xs font-medium text-muted">{t("clouds.base")}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight">{baseLabel}</p>
            {range && !clear && !observation.skyObscured && (
              <div className="mt-4" aria-hidden="true">
                <div className="relative h-2 overflow-hidden rounded-full bg-border/50">
                  <div
                    className="absolute h-full rounded-full bg-accent"
                    style={{
                      left: `${Math.min((range[0] / 2500) * 100, 98)}%`,
                      width: `${Math.max(2, (((range[1] ?? 2500) - range[0]) / 2500) * 100)}%`,
                    }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-xs text-muted">
                  <span>0 m</span>
                  <span>2500+ m</span>
                </div>
              </div>
            )}
            <p className="mt-3 text-xs leading-5 text-muted">{t("clouds.baseDescription")}</p>
          </div>
          <p className="mb-3 mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            {t("clouds.profile")}
          </p>
          <div className="space-y-2">
            <CloudLayerRow layer="high" code={observation.highType} />
            <CloudLayerRow layer="middle" code={observation.middleType} />
            <CloudLayerRow layer="low" code={observation.lowType} />
          </div>
          {observation.distanceKm >= 30 && (
            <p className="mt-4 flex items-start gap-2 rounded-card border border-border/60 bg-surface-muted/55 p-3 text-xs leading-5 text-muted">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
              {t("clouds.distanceNotice")}
            </p>
          )}
        </>
      )}
      <p className="mt-4 text-xs leading-5 text-muted">
        {t("clouds.source")}{" "}
        <a
          className="underline underline-offset-2 hover:text-accent"
          href="https://www.weather.gov/tg/obsfiles"
          target="_blank"
          rel="noreferrer"
        >
          NOAA/NWS
        </a>
        .
      </p>
    </Card>
  );
}
