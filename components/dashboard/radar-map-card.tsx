"use client";

import Link from "next/link";
import { ArrowUpRight, Map as MapIcon } from "lucide-react";
import { LazyRadarMapCanvas } from "@/components/map/lazy-radar-map-canvas";
import { Card } from "@/components/ui/card";
import { useRadar } from "@/hooks/use-radar";
import { useI18n } from "@/lib/i18n";
import type { WeatherRegion } from "@/types/weather-region";

function formatLatestFrame(timestamp: string | undefined, locale: string) {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Warsaw",
  }).format(date);
}

export function RadarMapCard({
  latitude,
  longitude,
  region,
}: {
  latitude?: number;
  longitude?: number;
  region: WeatherRegion;
}) {
  const { locale, t } = useI18n();
  const { data, isPending, isError } = useRadar("sri");
  const latestFrame = data?.frames.at(-1) ?? null;
  const latestFrameTime = formatLatestFrame(latestFrame?.timestamp, locale);
  const center =
    region === "PL" && Number.isFinite(latitude) && Number.isFinite(longitude)
      ? ([latitude as number, longitude as number] as [number, number])
      : null;

  return (
    <section aria-labelledby="radar-map-title">
      <Link
        href="/map?layer=radar&product=sri"
        className="group block rounded-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Card className="overflow-hidden transition duration-200 group-hover:border-accent/35 group-hover:shadow-card">
          <div className="flex items-start justify-between gap-4 p-5 sm:p-6">
            <div>
              <p className="section-kicker">{t("map.card.section")}</p>
              <h2 id="radar-map-title" className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">
                {t("map.card.title")}
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                {latestFrameTime
                  ? t("map.card.updated", { time: latestFrameTime })
                  : region === "GLOBAL"
                    ? t("map.card.coverage")
                    : t("map.card.description")}
              </p>
            </div>
            <div className="flex size-10 shrink-0 items-center justify-center rounded-control border border-border/70 bg-surface-muted text-accent transition group-hover:bg-foreground group-hover:text-background">
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </div>
          </div>

          <div className="relative h-56 border-t border-border/70 bg-surface-muted sm:h-64">
            {data && latestFrame && (
              <LazyRadarMapCanvas frame={latestFrame} bounds={data.bounds} center={center} interactive={false} />
            )}
            {isPending && !data && <div className="size-full animate-pulse bg-surface-muted" aria-hidden="true" />}
            {isError && !data && (
              <div className="grid size-full place-items-center p-5 text-center">
                <div>
                  <MapIcon className="mx-auto size-6 text-muted" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium">{t("map.card.unavailable")}</p>
                </div>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-surface/90 px-4 py-2 text-xs font-medium backdrop-blur-sm">
              <span>{t("map.products.sri.title")}</span>
              <span className="text-muted">mm/h</span>
            </div>
          </div>
        </Card>
      </Link>
      <p className="mt-2 text-right text-[0.68rem] text-muted">{t("map.source")}: IMGW-PIB · © OpenStreetMap</p>
    </section>
  );
}
