"use client";

import Link from "next/link";
import { CloudRain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNearbyPrecipitation } from "@/hooks/use-nearby-precipitation";
import { useI18n } from "@/lib/i18n";
import { useWeatherStore } from "@/lib/store";
import { formatDistance } from "@/lib/weather-utils";
import type { WeatherRegion } from "@/types/weather-region";

export function NearbyPrecipitationNotice({
  latitude,
  longitude,
  region,
}: {
  latitude?: number;
  longitude?: number;
  region: WeatherRegion;
}) {
  const { language, locale, t } = useI18n();
  const unit = useWeatherStore((state) => state.distanceUnit);
  const { result, timestamp, retry, isFetching } = useNearbyPrecipitation(latitude, longitude, region);
  if (result.status === "disabled" || result.status === "no-echo") return null;
  const hasPrecipitation = result.status === "nearby" || result.status === "local";
  const time = timestamp
    ? new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Warsaw",
      }).format(new Date(timestamp))
    : null;

  return (
    <div className="mt-5 rounded-card border border-border/60 bg-surface-muted p-3.5">
      <div className="flex items-start gap-2.5" role="status" aria-live="polite">
        <CloudRain className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 text-sm">
          {hasPrecipitation ? (
            <>
              <p className="font-medium">{t(result.status === "local" ? "radarNearby.local" : "radarNearby.title")}</p>
              {result.status === "nearby" && (
                <p className="mt-1 text-muted">
                  {t("radarNearby.distance", {
                    distance: formatDistance(Math.max(1, Math.round(result.distanceKm)), language, unit),
                  })}
                </p>
              )}
              <p className="mt-1 text-xs text-muted">{t("radarNearby.source", { time: time ?? "—" })}</p>
            </>
          ) : (
            <p className="text-muted">
              {t(
                result.status === "loading"
                  ? "radarNearby.loading"
                  : result.status === "stale"
                    ? "radarNearby.stale"
                    : "radarNearby.unavailable",
              )}
            </p>
          )}
        </div>
      </div>
      {hasPrecipitation ? (
        <Link
          href="/map?layer=radar&product=sri"
          className="mt-2 inline-block rounded-control text-sm font-medium text-accent underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {t("radarNearby.open")}
        </Link>
      ) : (
        result.status !== "loading" && (
          <Button
            variant="ghost"
            className="mt-1 min-h-10 px-2 text-xs"
            disabled={isFetching}
            onClick={() => void retry()}
          >
            {t("common.retry")}
          </Button>
        )
      )}
    </div>
  );
}
