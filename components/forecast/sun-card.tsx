"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Clock3, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { getCurrentForecastDate } from "@/lib/forecast-utils";
import { getSolarDetails, getSolarProgress, getSolarYearRange, type SolarLocation } from "@/lib/solar";
import type { DailyForecast } from "@/types/forecast";

const MINUTE = 60_000;

function duration(value: number | null) {
  if (value === null) return "—";
  const minutes = Math.max(0, Math.round(value / MINUTE));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}\u00a0h ${minutes % 60}\u00a0min` : `${minutes}\u00a0min`;
}

function Progress({ value, label, warm = false }: { value: number; label: string; warm?: boolean }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 overflow-hidden rounded-control bg-border/40"
    >
      <div className={`h-full rounded-control ${warm ? "bg-warning" : "bg-accent"}`} style={{ width: `${value}%` }} />
    </div>
  );
}

function SunArc({ progress, showMarker }: { progress: number | null; showMarker: boolean }) {
  const point = (fraction: number) => ({ x: 10 + 380 * fraction, y: 110 - 80 * Math.sin(Math.PI * fraction) ** 2 });
  const arc = (fraction: number) =>
    Array.from({ length: 81 }, (_, i) => {
      const p = point((i / 80) * fraction);
      return `${i ? "L" : "M"}${p.x},${p.y}`;
    }).join(" ");
  const path = arc(1);
  const marker = progress === null || !showMarker ? null : point(progress / 100);
  return (
    <svg viewBox="0 0 400 135" className="my-3 w-full" aria-hidden="true">
      <path d={`${path} L390,110 L10,110 Z`} className="fill-warning/10" />
      <path d="M10,110 H390" className="stroke-border" strokeDasharray="4 5" fill="none" />
      <path d={path} className="stroke-border" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path
        d={arc((progress ?? 100) / 100)}
        className="stroke-warning"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      {marker && <circle cx={marker.x} cy={marker.y} r="7" className="fill-warning stroke-surface" strokeWidth="3" />}
    </svg>
  );
}

export function SunCard({ day, location }: { day: DailyForecast; location: SolarLocation }) {
  const { t, locale } = useI18n();
  const titleId = useId();
  const [now, setNow] = useState<number | null>(null);
  const { latitude, longitude, timeZone } = location;
  const solar = useMemo(
    () => getSolarDetails(day, { latitude, longitude, timeZone }),
    [day, latitude, longitude, timeZone],
  );
  const year = Number(day.date.slice(0, 4));
  const range = useMemo(() => getSolarYearRange(year, latitude), [year, latitude]);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const initial = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);
  const clock = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    } catch {
      return null;
    }
  }, [locale, timeZone]);
  const time = (stamp: number | null) => {
    if (stamp === null || !clock) return "—";
    const date = getCurrentForecastDate({ now: new Date(stamp), timeZone });
    return `${clock.format(stamp)}${date > day.date ? ` ${t("sun.nextDay")}` : date < day.date ? ` ${t("sun.previousDay")}` : ""}`;
  };
  const progress = solar && now !== null ? getSolarProgress(day.date, timeZone, solar, now) : null;
  const annualProgress =
    solar && range && range.longest > range.shortest
      ? Math.max(0, Math.min(100, ((solar.calculatedLength - range.shortest) / (range.longest - range.shortest)) * 100))
      : null;
  const photoInterval = (interval: { start: number; end: number } | null) =>
    interval ? (
      <>
        <span>{time(interval.start)}</span>
        <span className="text-xs text-muted">–</span>
        <span>{time(interval.end)}</span>
      </>
    ) : (
      <span>—</span>
    );
  const changeMinutes = solar ? Math.round(solar.change / MINUTE) : null;
  return (
    <Card role="region" aria-labelledby={titleId} className="p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 id={titleId} className="flex items-center gap-2 text-xl font-semibold">
          <Sun aria-hidden="true" className="size-6 text-warning" />
          {t("sun.title")}
        </h3>
        <span className="rounded-control bg-surface-muted px-3 py-1 text-xs font-semibold uppercase tracking-wider text-muted">
          {solar?.polar
            ? t(solar.polar === "day" ? "sun.polarDay" : "sun.polarNight")
            : progress
              ? t(progress.isDay ? "sun.day" : "sun.night")
              : t("sun.selectedDay")}
        </span>
      </div>
      {!solar ? (
        <p className="mt-4 text-sm text-muted">{t("sun.unavailable")}</p>
      ) : (
        <div className="mt-2 grid gap-6 lg:grid-cols-2 lg:gap-8">
          <div>
            {!solar.polar && <SunArc progress={progress?.percent ?? null} showMarker={Boolean(progress?.isDay)} />}
            <dl className="mt-4 grid grid-cols-2 gap-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <Sunrise
                  aria-hidden="true"
                  className="size-8 shrink-0 rounded-control bg-warning/10 p-2 text-warning sm:size-10"
                />
                <div>
                  <dt className="text-xs text-muted">{t("forecast.sunrise")}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{time(solar.sunrise)}</dd>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 sm:gap-3">
                <div className="text-right">
                  <dt className="text-xs text-muted">{t("forecast.sunset")}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{time(solar.sunset)}</dd>
                </div>
                <Sunset
                  aria-hidden="true"
                  className="size-8 shrink-0 rounded-control bg-warning/10 p-2 text-warning sm:size-10"
                />
              </div>
            </dl>
            <div className="mt-5 rounded-card bg-surface-muted/65 p-4">
              <h4 className="text-sm font-semibold">{t("sun.photoLight")}</h4>
              <table className="mt-3 w-full table-fixed text-center text-sm">
                <thead>
                  <tr className="text-xs font-medium text-muted">
                    <td />
                    <th scope="col" className="pb-2 font-medium">
                      {t("sun.morning")}
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      {t("sun.evening")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row" className="border-l-2 border-warning pl-2 text-left text-xs font-medium">
                      {t("sun.goldenHour")}
                    </th>
                    <td className="py-2">
                      <div className="flex flex-col tabular-nums">{photoInterval(solar.goldenMorning)}</div>
                    </td>
                    <td className="py-2">
                      <div className="flex flex-col tabular-nums">{photoInterval(solar.goldenEvening)}</div>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row" className="border-l-2 border-accent pl-2 text-left text-xs font-medium">
                      {t("sun.blueHour")}
                    </th>
                    <td className="py-2">
                      <div className="flex flex-col tabular-nums">{photoInterval(solar.blueMorning)}</div>
                    </td>
                    <td className="py-2">
                      <div className="flex flex-col tabular-nums">{photoInterval(solar.blueEvening)}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div className="space-y-5 lg:pt-5">
            {progress?.percent !== null && progress?.percent !== undefined && (
              <div>
                <div className="mb-2 flex justify-between gap-3 text-sm">
                  <span className="text-muted">{t("sun.progress")}</span>
                  <span className="font-semibold tabular-nums">{Math.round(progress.percent)}%</span>
                </div>
                <Progress value={progress.percent} label={t("sun.progress")} warm />
                <p className="mt-2 text-sm text-muted">
                  {progress.remaining !== null
                    ? t(progress.until === "sunrise" ? "sun.untilSunrise" : "sun.untilSunset", {
                        duration: duration(progress.remaining),
                      })
                    : t("sun.afterSunset")}
                </p>
              </div>
            )}
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-card bg-surface-muted/65 p-3 sm:p-4">
                <dt className="flex items-center gap-2 text-xs text-muted">
                  <Clock3 aria-hidden="true" className="size-4 shrink-0" />
                  {t("sun.duration")}
                </dt>
                <dd className="mt-3 text-base font-semibold tabular-nums sm:text-2xl">{duration(solar.duration)}</dd>
              </div>
              <div className="rounded-card bg-surface-muted/65 p-3 sm:p-4">
                <dt className="text-xs text-muted">{t("sun.shorterThanLongest")}</dt>
                <dd className="mt-3 text-base font-semibold tabular-nums text-accent sm:text-2xl">
                  {duration(range ? Math.max(0, range.longest - solar.calculatedLength) : null)}
                </dd>
                <dd className="mt-1 text-xs text-muted">
                  {changeMinutes === null
                    ? "—"
                    : t("sun.change", {
                        minutes: `${changeMinutes > 0 ? "+" : changeMinutes < 0 ? "−" : ""}${Math.abs(changeMinutes)}`,
                      })}
                </dd>
              </div>
            </dl>
            <div>
              <div className="mb-2 flex justify-between gap-3 text-sm">
                <span className="text-muted">{t("sun.yearCycle")}</span>
                <span className="font-semibold tabular-nums">
                  {annualProgress === null ? "—" : `${Math.round(annualProgress)}%`}
                </span>
              </div>
              {annualProgress !== null && <Progress value={annualProgress} label={t("sun.yearCycle")} />}
              <dl className="mt-3 flex justify-between gap-3 text-xs text-muted">
                <div>
                  <dt>{t("sun.shortest")}</dt>
                  <dd className="mt-1 tabular-nums">{duration(range?.shortest ?? null)}</dd>
                </div>
                <div className="text-right">
                  <dt>{t("sun.longest")}</dt>
                  <dd className="mt-1 tabular-nums">{duration(range?.longest ?? null)}</dd>
                </div>
              </dl>
            </div>
            <div className="flex flex-wrap justify-between gap-3 border-t border-border/50 pt-4 text-xs text-muted">
              <p className="flex items-center gap-2">
                <Moon aria-hidden="true" className="size-4" />
                {t("sun.lastLight", { time: time(solar.lastLight) })}
              </p>
              <p>
                {t("sun.uvMax")}{" "}
                {day.uvIndexMax == null
                  ? "—"
                  : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(day.uvIndexMax)}
                {day.uvIndexMaxTime ? ` · ${day.uvIndexMaxTime.slice(11, 16)}` : ""}
              </p>
            </div>
          </div>
        </div>
      )}
      <details className="mt-4 border-t border-border/50 pt-3 text-xs leading-5 text-muted">
        <summary className="cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          {t("sun.about")}
        </summary>
        <p className="mt-2">{t("sun.source", { timeZone })}</p>
        <p className="mt-1">{t("sun.calculation")}</p>
      </details>
    </Card>
  );
}
